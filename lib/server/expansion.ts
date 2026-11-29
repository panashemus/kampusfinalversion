import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {HttpError,requireUser} from './auth';
const OWNER_ID='d6d538f3-2623-483a-a8bd-c4fa25a01797';
const OWNER_EMAIL='musungwa60@gmail.com';
export function expansionService(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)throw new HttpError(503,'Interest registration is temporarily unavailable. Please try again later.');return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
export function digest(value:string){const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new HttpError(503,'Interest registration is temporarily unavailable.');return createHmac('sha256',key).update('expansion-v1:'+value).digest('hex');}
export function challenge(){const value=Date.now()+'.'+randomUUID();return value+'.'+digest(value);}
export function checkChallenge(token:string){const [stamp,nonce,signature]=token.split('.');const age=Date.now()-Number(stamp);const expected=digest(stamp+'.'+nonce);if(!signature||signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected))||age<1800||age>3600000)throw new HttpError(400,'Please take a moment to review your response, then retry. If this page has been open for an hour, refresh it.');}
export async function expansionOwner(req:Request){const {db,user}=await requireUser(req);if(user.id!==OWNER_ID||user.email?.toLowerCase()!==OWNER_EMAIL||!user.email_confirmed_at)throw new HttpError(403,'Expansion Intelligence is restricted to the verified Kampus owner.');const {data,error}=await db.rpc('is_expansion_owner');if(error||!data)throw new HttpError(403,'Expansion Intelligence is restricted to the verified Kampus owner.');return db;}
export function sameOrigin(req:Request){const origin=req.headers.get('origin');if(origin!==new URL(req.url).origin)throw new HttpError(403,'Submit through the Kampus form.');}
