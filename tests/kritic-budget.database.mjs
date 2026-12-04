import assert from 'node:assert/strict';
import {fixtureDatabase,asRole} from './database.mjs';
const {db,ids}=await fixtureDatabase();
const query=(role,sql,args=[])=>asRole(db,role,ids.a,sql,args);
const attempt=async(tokens=100)=>(await query('service_role',"select reserve_gemini_attempt('gemini-4-hydrogen','kritic',$1) ok",[tokens]))[0].ok;
try {
 const tickets=[];
 for(let i=1;i<=20;i++){const [{r}]=await query('authenticated','select reserve_kritic_request_v2() r');assert.equal(r.remaining,20-i);assert.equal(r.final,i===20);tickets.push(r.ticket);}
 assert.equal((await query('authenticated','select reserve_kritic_request_v2() r'))[0].r,null);
 for(const expected of [true,false])assert.equal((await query('service_role','select release_failed_kritic_request_v2($1) ok',[tickets[0]]))[0].ok,expected);
 assert.equal((await query('authenticated','select reserve_kritic_request_v2() r'))[0].r.final,false);
 for(let i=0;i<4;i++)assert.equal(await attempt(),true);assert.equal(await attempt(),false);
 for(let i=4;i<15;i++){await db.exec("update gemini_attempts set at=at-interval '61 seconds'");assert.equal(await attempt(),true);}
 assert.equal(await attempt(),false);await db.exec("update gemini_attempts set at=at-interval '25 hours'");
 assert.equal(await attempt(180000),true);assert.equal(await attempt(21000),false);
 await assert.rejects(query('authenticated',"select reserve_gemini_attempt('gemini-4-hydrogen','kritic',1)"));
 await assert.rejects(query('authenticated','select * from gemini_attempts'));await assert.rejects(query('anon','select reserve_kritic_request_v2()'));
 assert.equal((await query('authenticated','select * from academic_attempt_summary()')).length,0);
 console.log('PASS 20 reservations, final-slot uniqueness, idempotent refund, rolling windows, input budget and private access');
} finally {await db.close();}
