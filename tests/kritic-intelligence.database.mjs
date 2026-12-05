import assert from 'node:assert/strict';
import { fixtureDatabase, asRole } from './database.mjs';

const { db, ids } = await fixtureDatabase();
const query = (role, uid, sql, args = []) => asRole(db, role, uid, sql, args);

try {
  const leaseA = '00000000-0000-4000-8000-000000000001';
  const leaseB = '00000000-0000-4000-8000-000000000002';
  const claim = async (token) => (await query('service_role', null,
    'SELECT public.claim_kritic_delivery($1,$2) AS ok', [ids.a, token]))[0].ok;
  assert.equal(await claim(leaseA), true);
  assert.equal(await claim(leaseB), false);
  await query('service_role', null, 'SELECT public.release_kritic_delivery($1,$2)', [ids.a, leaseB]);
  assert.equal(await claim(leaseB), false);
  await query('service_role', null, 'SELECT public.release_kritic_delivery($1,$2)', [ids.a, leaseA]);
  assert.equal(await claim(leaseB), true);
  await assert.rejects(query('authenticated', ids.a, 'SELECT public.claim_kritic_delivery($1,$2)', [ids.a, leaseA]));
  // 1. Strict RLS lockdown on all 9 new server-side intelligence & telemetry tables
  const privateTables = [
    'kritic_runtime_config',
    'kritic_research_findings',
    'kritic_academic_intents',
    'kritic_curated_responses',
    'kritic_variant_history',
    'kritic_request_idempotency',
    'kritic_curated_bursts',
    'kritic_telemetry_events',
    'kritic_research_queue',
  ];
  for (const tbl of privateTables) {
    await assert.rejects(query('anon', null, `SELECT * FROM public.${tbl}`), /permission denied/i, `anon blocked on ${tbl}`);
    await assert.rejects(query('authenticated', ids.a, `SELECT * FROM public.${tbl}`), /permission denied/i, `authenticated blocked on ${tbl}`);
  }

  // 2. Direct curated rate limiter MUST NOT touch AI generation budgets, reservations, final_turn, or gemini_attempts
  const beforeBudgets = (await db.query("SELECT scope, used FROM public.request_budgets WHERE scope LIKE 'kritic:%' ORDER BY scope")).rows;
  const beforeRes = (await db.query('SELECT count(*)::int AS c FROM public.kritic_reservations')).rows[0].c;
  const beforeGem = (await db.query('SELECT count(*)::int AS c FROM public.gemini_attempts')).rows[0].c;

  // 20 curated interactions within 1 minute succeed, 21st triggers per-minute anti-abuse guard
  for (let i = 1; i <= 20; i++) {
    const [{ r }] = await query('authenticated', ids.a, 'SELECT public.reserve_kritic_curated_interaction() AS r');
    assert.equal(r.allowed, true, `curated interaction #${i} allowed`);
    assert.equal(r.daily_remaining, 120 - i);
  }
  const [{ r: burstBlocked }] = await query('authenticated', ids.a, 'SELECT public.reserve_kritic_curated_interaction() AS r');
  assert.equal(burstBlocked.allowed, false);
  assert.equal(burstBlocked.reason, 'rate_limited_minute');

  // Verify ZERO AI quota impact after 20 curated hits!
  const afterBudgets = (await db.query("SELECT scope, used FROM public.request_budgets WHERE scope LIKE 'kritic:%' ORDER BY scope")).rows;
  const afterRes = (await db.query('SELECT count(*)::int AS c FROM public.kritic_reservations')).rows[0].c;
  const afterGem = (await db.query('SELECT count(*)::int AS c FROM public.gemini_attempts')).rows[0].c;
  assert.deepEqual(afterBudgets, beforeBudgets, 'Curated interactions must never deduct student or global AI budgets');
  assert.equal(afterRes, beforeRes, 'Curated interactions must never create AI reservations or advance final_turn');
  assert.equal(afterGem, beforeGem, 'Curated interactions must never record Gemini attempts');

  // Verify student STILL has all 20 AI-generation requests untouched!
  const [{ r: firstAi }] = await query('authenticated', ids.a, 'SELECT public.reserve_kritic_request_v3() AS r');
  assert.equal(firstAi.remaining, 19);
  assert.equal(firstAi.final, false);

  // Verify anon cannot invoke curated limiter
  await assert.rejects(query('anon', null, 'SELECT public.reserve_kritic_curated_interaction()'));

  // 3. Student feedback RPC: owner can rate own assistant message; peer cannot spoof it
  const chatId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const msgId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  await query('authenticated', ids.a, `
    INSERT INTO public.kritic_chats(id, user_id, title, course_code, university)
    VALUES ($1, $2, 'MAT111 session', 'BSc', 'UB')
  `, [chatId, ids.a]);
  await query('authenticated', ids.a, `
    INSERT INTO public.kritic_messages(id, chat_id, user_id, role, content, routing_path, curated_response_id, curated_content_version, teaching_approach)
    VALUES ($1, $2, $3, 'assistant', 'Curated MAT111 guidance', 'curated_direct', 'RSP-UB-MAT111-PASS-01', '2026-12-05.1', 'historical_assessment_insight')
  `, [msgId, chatId, ids.a]);

  // Peer (ids.b) MUST NOT be able to submit feedback on ids.a's message
  const [{ ok: peerFb }] = await query('authenticated', ids.b, 'SELECT public.submit_kritic_message_feedback($1, -1::smallint) AS ok', [msgId]);
  assert.equal(peerFb, false);

  // Owner (ids.a) CAN submit valid feedback (-1 queues research review)
  await db.query(`INSERT INTO public.kritic_variant_history(id,user_id,response_id,intent_id,module_code,teaching_approach,content_version)
    VALUES ($1,$2,'RSP-UB-MAT111-PASS-01','pass','MAT111','historical_assessment_insight','2026-12-05.1')`, [msgId, ids.a]);
  const [{ ok: ownFb }] = await query('authenticated', ids.a, 'SELECT public.submit_kritic_message_feedback($1, -1::smallint) AS ok', [msgId]);
  assert.equal(ownFb, true);
  const qRows = (await db.query("SELECT id, gap_reason, occurrence_count FROM public.kritic_research_queue WHERE id = 'fb:RSP-UB-MAT111-PASS-01'")).rows;
  assert.equal(qRows.length, 1);
  assert.equal(qRows[0].gap_reason, 'poor_feedback');
  await query('authenticated', ids.a, 'SELECT public.submit_kritic_message_feedback($1,-1::smallint)', [msgId]);
  assert.equal((await db.query("SELECT occurrence_count FROM public.kritic_research_queue WHERE id = 'fb:RSP-UB-MAT111-PASS-01'")).rows[0].occurrence_count, 1);

  // Invalid rating rejected
  const [{ ok: badRating }] = await query('authenticated', ids.a, 'SELECT public.submit_kritic_message_feedback($1, 5::smallint) AS ok', [msgId]);
  assert.equal(badRating, false);

  // 4. Admin telemetry summary & runtime mode feature switch
  const [{ s: studentSummary }] = await query('authenticated', ids.a, 'SELECT public.kritic_intelligence_telemetry_summary() AS s');
  assert.equal(studentSummary, null, 'Non-admin students must not read telemetry summary');

  const [{ ok: studentSwitch }] = await query('authenticated', ids.a, "SELECT public.kritic_set_runtime_mode('off') AS ok");
  assert.equal(studentSwitch, false, 'Non-admin students must not change runtime switch');

  const [{ ok: adminOff }] = await query('authenticated', ids.admin, "SELECT public.kritic_set_runtime_mode('off') AS ok");
  assert.equal(adminOff, true);
  const [{ s: adminSummary }] = await query('authenticated', ids.admin, 'SELECT public.kritic_intelligence_telemetry_summary() AS s');
  assert.equal(adminSummary.config.curated_mode, 'off');
  assert.equal(adminSummary.research_queue.length, 1);

  const [{ ok: badMode }] = await query('authenticated', ids.admin, "SELECT public.kritic_set_runtime_mode('invalid') AS ok");
  assert.equal(badMode, false);

  // 5. Verified owner gets curated access without deducting student pool
  const owner = 'd6d538f3-2623-483a-a8bd-c4fa25a01797';
  await db.query('INSERT INTO auth.users(id, email, email_confirmed_at) VALUES($1, $2, now())', [owner, 'musungwa60@gmail.com']);
  await db.query('UPDATE public.profiles SET is_admin=true, verified=true, email_verified=true WHERE id=$1', [owner]);
  const [{ r: ownerCurated }] = await query('authenticated', owner, 'SELECT public.reserve_kritic_curated_interaction() AS r');
  assert.equal(ownerCurated.allowed, true);
  assert.equal(ownerCurated.unlimited, true);

  console.log('PASS all Kritic Precomputed Intelligence database, RLS, quota-isolation, feedback, and rollback-switch checks');
} finally {
  await db.close();
}
