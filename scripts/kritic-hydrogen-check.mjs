// Run explicitly in the intended Vercel production environment. Never part of normal builds.
// Only the fixed synthetic question and its answer may appear in operator logs.
import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';

const model = 'gemini-4-hydrogen';
const env = process.env;
if (env.VERCEL_ENV !== 'production' || env.KRITIC_HYDROGEN_TRIAL_ENABLED === 'true')
  throw new Error('The smoke check requires the disabled trial in production.');
const pin = env.KRITIC_KAMPUS_KEY_SHA256;
if (!env.GEMINI_API_KEY || !/^[a-f0-9]{64}$/.test(pin || '') ||
    createHash('sha256').update(env.GEMINI_API_KEY).digest('hex') !== pin)
  throw new Error('The deployed credential does not match the verified Kampus project key. No generation sent.');
console.log('HYDROGEN_CHECK: Production key matches the independently verified billing-disabled Kampus project.');

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {auth:{persistSession:false}});
const prompt = 'MAT111: A classmate cancels x − 3 in (x² − 9)/(x − 3) and concludes that the original function equals 6 at x = 3. Is that correct? Explain its value there, its limit, and one self-check in at most 90 words.';
const body = JSON.stringify({
  contents:[{role:'user', parts:[{text:prompt}]}],
  systemInstruction:{parts:[{text:'Tutor a student on their final study turn. Answer the question directly in English.'}]},
  generationConfig:{thinkingConfig:{thinkingLevel:'low'}, maxOutputTokens:6144},
});
const claim = await db.from('request_budgets').insert({scope:'ops:kritic:hydrogen-smoke-30s',bucket:'2026-12-04',used:1});
if (claim.error) throw new Error('Could not claim the single release check. No generation sent.');
const budget = await db.rpc('reserve_gemini_attempt',{p_model:model,p_feature:'kritic',p_input:Buffer.byteLength(body)+512});
if (budget.error || budget.data !== true) throw new Error('Shared capacity unavailable. No generation sent.');
const start = Date.now();
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
  method:'POST', redirect:'error', signal:AbortSignal.timeout(30_000),
  headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'}, body,
});
console.log('HYDROGEN_CHECK: HTTP',res.status,'in',Date.now()-start,'ms.');
if (!res.ok) throw new Error('Hydrogen was unavailable. No fallback or retry.');
const data = await res.json();
const candidate = data.candidates?.[0];
const answer = candidate?.content?.parts?.filter(p=>!p.thought && typeof p.text==='string').map(p=>p.text).join('').trim();
if (!/^gemini-4-hydrogen(?:$|[-.][a-z0-9.-]+$)/i.test(data.modelVersion || '') ||
    candidate?.finishReason !== 'STOP' || !answer)
  throw new Error('No complete answer with confirmed Hydrogen model identity.');
console.log('HYDROGEN_CHECK: actual model',data.modelVersion,'answer',JSON.stringify(answer.slice(0,1600)));
if (!/undefin|not defined|does not exist|no value/i.test(answer) || !/\b6\b|\bsix\b/i.test(answer))
  throw new Error('Synthetic academic answer failed the initial correctness check.');
console.log('HYDROGEN_CHECK: Ready for academic review. This check cannot activate the trial.');
