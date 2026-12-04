const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText, filename);

test('A verified student receives contextual teaching through the application route and is refunded on total failure', async t => {
  const root = path.resolve(__dirname,'..');
  const auth = require('../lib/server/auth.ts');
  const profile = {verified:true,email_verified:true,course_code:'Business Information Systems',university:'UB'};
  let remaining=19, fail=false, refunds=0;
  const attempts=[];
  const db = {from:()=>({select:()=>({eq:()=>({single:async()=>({data:profile})})})}),
    rpc: async()=>({data:{ticket:remaining===null ? null : 'synthetic',remaining,final:remaining===0}})};
  const admin = {rpc:async(name,params)=>{
    if (name==='release_failed_kritic_request_v2') refunds++;
    else { assert.equal(name,'reserve_gemini_attempt'); attempts.push(params.p_model); }
    return {data:true};
  }};
  const originalLoad=Module._load;
  t.mock.method(Module,'_load', function(id,parent,main){
    if (id==='@/lib/server/auth') return {...auth,requireUser:async()=>({db,user:{id:'synthetic'}})};
    if (id==='@supabase/supabase-js') return {createClient:()=>admin};
    return originalLoad.call(this,id.startsWith('@/')?path.join(root,id.slice(2))+'.ts':id,parent,main);
  });
  process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY='mocked-in-process';
  process.env.GEMINI_API_KEY='test-only';
  process.env.KRITIC_ACADEMIC_PACKS ||= JSON.stringify({MAT111:{topics:'algebra',task:'Factor x² − 7x + 12 = 0.',hint:'factor pairs',check:'multiply',historical:'Historical UB outlines'}});
  const {POST}=require('../app/api/kritic-audit/route.ts');
  const calls=[];
  t.mock.method(global,'fetch',async(url,opts)=>{
    const body=JSON.parse(opts.body); calls.push({url,body});
    return fail ? Response.json({}, {status:503}) : Response.json({candidates:[{content:{parts:[{text:'Factor the quadratic and check by multiplying.'}]}}]});
  });
  const history=[{role:'user',content:'my friend is struggling with mat111'},{role:'assistant',content:'Try factoring this quadratic.'}];
  const send=()=>POST(new Request('https://example.test/api/kritic-audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({promptText:'idk',history})}));
  assert.equal((await send()).status,200);
  assert.match(calls[0].url,/gemini-3.5-flash-lite/);
  assert.match(calls[0].body.systemInstruction.parts[0].text,/MAT111/);
  assert.match(JSON.stringify(calls[0].body.contents),/Try factoring/);
  remaining=0; delete process.env.KRITIC_HYDROGEN_TRIAL_ENABLED;
  assert.equal((await send()).status,200);
  assert.match(calls[1].url,/gemini-3.8-flash/);
  assert.match(calls[1].body.systemInstruction.parts[0].text,/last daily turn/);
  assert.equal(refunds,0);
  fail=true;
  assert.equal((await send()).status,502);
  assert.equal(refunds,1);
  remaining=17;
  history[1].content='Factor x² − 7x + 12 = 0.';
  const hint=await send();
  assert.equal(hint.status,200);
  assert.match((await hint.json()).benchmark_used,/Saved tutor hint/);
  assert.equal(refunds,2);
  remaining=null;
  assert.equal((await send()).status,200);
  assert.equal(refunds,2, 'The owner never refunds units from the student pool');
  assert.equal(attempts.length,calls.length);
  assert.ok(attempts.every(model=>!model.includes('hydrogen')));
  fail=false;
  process.env.KRITIC_HYDROGEN_TRIAL_ENABLED='true';
  process.env.KRITIC_VERIFIED_FREE_PROJECT='gen-lang-client-0200868167';
  process.env.KRITIC_KAMPUS_KEY_SHA256=require('node:crypto').createHash('sha256').update('test-only').digest('hex');
  for (remaining=19; remaining>=1; remaining--) {
    assert.equal((await send()).status,200);
    assert.doesNotMatch(calls.at(-1).url,/hydrogen/);
  }
  remaining=0;
  assert.equal((await send()).status,200);
  assert.match(calls.at(-1).url,/gemini-4-hydrogen/);
  assert.equal(calls.at(-1).body.generationConfig.thinkingConfig.thinkingLevel,'low');
  remaining=null;
  assert.equal((await send()).status,200);
  assert.doesNotMatch(calls.at(-1).url,/hydrogen/);
  remaining=0;
  process.env.GEMINI_API_KEY='different-project-fixture';
  assert.equal((await send()).status,200);
  assert.match(calls.at(-1).url,/gemini-3.8-flash/);
});
