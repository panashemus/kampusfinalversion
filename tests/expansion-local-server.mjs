import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import http from 'node:http';
const db=new PGlite();
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;`);
await db.exec(fs.readFileSync('supabase/migrations/20261129090000_expansion_intelligence.sql','utf8'));
const owner='d6d538f3-2623-483a-a8bd-c4fa25a01797',other='11111111-1111-4111-8111-111111111111';
await db.query('INSERT INTO auth.users VALUES($1,$2,now()),($3,$2,now())',[owner,'musungwa60@gmail.com',other]);
async function as(role,id,sql,args=[]){await db.exec('BEGIN');try{await db.exec('SET LOCAL ROLE '+role);await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[id||'']);const r=await db.query(sql,args);await db.exec('COMMIT');return r.rows;}catch(e){await db.exec('ROLLBACK');throw e;}}

let queue=Promise.resolve();const run=(...args)=>{const p=queue.then(()=>as(...args));queue=p.catch(()=>{});return p;};
const server=http.createServer(async(req,res)=>{
 const send=(status,body)=>res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'http://localhost:3000','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-supabase-api-version','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}).end(JSON.stringify(body));
 if(req.method==='OPTIONS')return send(200,{});
 const url=new URL(req.url,'http://127.0.0.1:54329');const token=String(req.headers.authorization||'').replace('Bearer ','');const uid=token==='qa-owner'?owner:token==='qa-member'?other:null;const role=token==='synthetic-service-key'?'service_role':uid?'authenticated':'anon';
 try{
 if(url.pathname==='/auth/v1/user')return send(uid?200:401,uid?{id:uid,email:'musungwa60@gmail.com',email_confirmed_at:new Date().toISOString(),aud:'authenticated',role:'authenticated'}:{message:'Not authenticated'});
 let raw='';for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):{};
 if(url.pathname==='/rest/v1/rpc/is_expansion_owner')return send(200,(await run(role,uid,'SELECT is_expansion_owner() AS value'))[0].value);
 if(url.pathname==='/rest/v1/rpc/expansion_reserve_attempt')return send(200,(await run(role,uid,'SELECT expansion_reserve_attempt($1) AS value',[body.bucket]))[0].value);
 if(url.pathname==='/rest/v1/expansion_responses'){
 if(req.method==='POST'){const keys=Object.keys(body);if(keys.some(k=>!/^[a-z_]+$/.test(k)))throw Error('bad key');const inserted=await run(role,uid,'INSERT INTO expansion_responses('+keys.join(',')+') VALUES('+keys.map((_,i)=>'$'+(i+1)).join(',')+') RETURNING id',Object.values(body));return send(201,inserted[0]);}
 if(req.method==='PATCH'||req.method==='DELETE'){const values=[];let where='';const ids=url.searchParams.get('id');if(ids?.startsWith('in.(')){const list=ids.slice(4,-1).split(',');values.push(list);where='id=ANY($1::uuid[])';}else if(url.searchParams.get('user_id')?.startsWith('eq.')){values.push(url.searchParams.get('user_id').slice(3));where='user_id=$1';}else throw Error('Missing privacy filter');const sql=req.method==='DELETE'?'DELETE FROM expansion_responses WHERE '+where:'UPDATE expansion_responses SET email=NULL,updates_consent=false,consent_at=NULL WHERE '+where;await run(role,uid,sql,values);return send(200,null);}
 const values=[];const where=[];for(const [key,v] of url.searchParams){if(key==='created_at'){values.push(v.slice(4));where.push('created_at '+(v.startsWith('gte.')?'>=':'<=')+' $'+values.length);}}
 const offset=Number(url.searchParams.get('offset')||0),limit=Math.min(500,Number(url.searchParams.get('limit')||500));return send(200,await run(role,uid,'SELECT * FROM expansion_responses'+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY created_at DESC,id LIMIT '+limit+' OFFSET '+offset,values));}
 return send(404,{message:'No fixture route'});
 }catch(e){return send(400,{code:e.code||'FIXTURE',message:e.message});}
});server.listen(54329,'127.0.0.1',()=>console.log('Expansion isolated fixture on 54329; synthetic identities, in-memory database only.'));
