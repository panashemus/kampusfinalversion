import {cookies} from 'next/headers';
import {randomUUID} from 'node:crypto';
import institutions from '@/data/expansion/institutions.json';
import {interestSchema} from '@/lib/expansion';
import {boundedJson,errorResponse,HttpError,requireUser} from '@/lib/server/auth';
import {challenge,checkChallenge,digest,expansionService,sameOrigin} from '@/lib/server/expansion';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(){try{const jar=await cookies();let id=jar.get('kampus-interest')?.value;if(!id||!/^[-a-f0-9]{36}\.[a-f0-9]{64}$/.test(id)||id.split('.')[1]!==digest('cookie:'+id.split('.')[0])){const uuid=randomUUID();id=uuid+'.'+digest('cookie:'+uuid);jar.set('kampus-interest',id,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:31536000,path:'/api/expansion'});}return Response.json({challenge:challenge()},{headers:{'Cache-Control':'no-store'}});}catch(e){return errorResponse(e);}}
export async function POST(req:Request){try{
 sameOrigin(req);const parsed=interestSchema.safeParse(await boundedJson(req,12000));if(!parsed.success)throw new HttpError(400,parsed.error.issues[0].message);const p=parsed.data;
 if(p.website)throw new HttpError(400,'Unable to accept this response.');checkChallenge(p.challenge);
 const id=(await cookies()).get('kampus-interest')?.value;const [uuid,signature]=id?.split('.')||[];if(!uuid||signature!==digest('cookie:'+uuid))throw new HttpError(400,'Refresh the form and enable essential cookies to submit.');
 const user=req.headers.has('authorization')?(await requireUser(req)).user:null;
 const service=expansionService();
 // Vercel overwrites x-vercel-forwarded-for. Never trust arbitrary client x-forwarded-for.
 const ip=process.env.VERCEL?req.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim():null;
 for(const [bucket,quota] of [[digest('browser:'+uuid),8],...(ip?[[digest('ip:'+ip),120]]:[])] as [string,number][]){const {data,error}=await service.rpc('expansion_reserve_attempt',{bucket,quota});if(error)throw new HttpError(503,'Submission controls are unavailable. Please try again later.');if(!data)throw new HttpError(429,'Thanks for your interest. Please wait an hour before sending more responses.');}
 const respondent_key=digest(user?'user:'+user.id:p.email?'email:'+p.email.toLowerCase():'guest:'+uuid);
 const {data:created,error}=await service.from('expansion_responses').insert({user_id:user?.id||null,respondent_key,country_code:p.country_code,city:p.city,institution:p.institution,institution_listed:institutions.some(i=>i.alpha_two_code===p.country_code&&i.name===p.institution),comments:p.comments,email:p.updates_consent?p.email.toLowerCase():null,updates_consent:p.updates_consent,consent_at:p.updates_consent?new Date().toISOString():null}).select('id').single();
 if(error&&error.code!=='23505')throw new HttpError(503,'Your response could not be saved. Please try again.');
 if(created?.id){const jar=await cookies();const [previous,signature]=(jar.get('kampus-interest-receipts')?.value||'').split('.');const ids=signature===digest('receipts:'+previous)?previous.split(','):[];const list=Array.from(new Set([...ids,created.id])).slice(-50).join(',');jar.set('kampus-interest-receipts',list+'.'+digest('receipts:'+list),{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:31536000,path:'/api/expansion'});}
 return Response.json({ok:true,message:'Thank you for helping shape the future of Kampus. This records your interest; it does not promise a launch.'},{status:201,headers:{'Cache-Control':'no-store'}});
 }catch(e){return errorResponse(e);}}
