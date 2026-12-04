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
 const owner='d6d538f3-2623-483a-a8bd-c4fa25a01797';
 const email='musungwa60@gmail.com';
 await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[owner,email]);
 await db.query('update public.profiles set is_admin=true, verified=true, email_verified=true where id=$1',[owner]);
 await db.exec("update public.request_budgets set used=100 where scope='kritic:global'");
 const reserve = async id=>(await asRole(db,'authenticated',id,'select public.reserve_kritic_request_v3() as r'))[0].r;
 const before=(await db.query('select * from public.request_budgets order by scope,bucket')).rows;
 for(let i=0;i<25;i++) assert.deepEqual(await reserve(owner),{unlimited:true,remaining:null,final:false,ticket:null});
 assert.deepEqual((await db.query('select * from public.request_budgets order by scope,bucket')).rows,before);
 assert.equal(await reserve(ids.a),null);
 assert.equal(await reserve(ids.admin),null);
 await db.query('update public.profiles set is_admin=false where id=$1',[owner]);
 assert.equal(await reserve(owner),null);
 await db.query('update public.profiles set is_admin=true where id=$1',[owner]);
 await db.query('update auth.users set email_confirmed_at=null where id=$1',[owner]);
 assert.equal(await reserve(owner),null);
 await assert.rejects(query('anon','select public.reserve_kritic_request_v3()'));
 console.log('PASS owner admitted 25 times after shared pool exhaustion, zero student debits, other admins and unverified sessions remain limited');
 console.log('PASS 20 reservations, final-slot uniqueness, idempotent refund, rolling windows, input budget and private access');
} finally {await db.close();}
