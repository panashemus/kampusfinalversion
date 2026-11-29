import {z} from 'zod';
import source from '@/data/expansion/countries.json';

export const countries = source.sort((a,b)=>a.name.localeCompare(b.name));
const clean=(max:number)=>z.string().transform(s=>s.normalize('NFKC').trim().replace(/\s+/g,' ')).pipe(z.string().min(1).max(max));
export const interestSchema=z.object({
 country_code:z.string().refine(s=>countries.some(c=>c.code===s),'Choose a country.'),
 city:clean(120),institution:clean(240),comments:z.string().trim().max(1500).default(''),
 email:z.union([z.literal(''),z.string().trim().email().max(254)]).default(''),
 updates_consent:z.boolean(),website:z.string().max(200).default(''),
 challenge:z.string().max(300),
}).superRefine((p,ctx)=>{if(p.email&&!p.updates_consent)ctx.addIssue({code:'custom',path:['updates_consent'],message:'Consent is required to store your email for updates.'});if(p.updates_consent&&!p.email)ctx.addIssue({code:'custom',path:['email'],message:'Add an email address for updates.'});});
export type ExpansionResponse={id:string;created_at:string;user_id:string|null;respondent_key:string;country_code:string;city:string;institution:string;institution_listed:boolean;comments:string;email:string|null;updates_consent:boolean;consent_at:string|null};
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
export function responseCsv(rows:ExpansionResponse[]){const fields=['created_at','country_code','city','institution','comments','email','updates_consent','consent_at'] as const;return '\uFEFF'+[fields.join(','),...rows.map(r=>fields.map(f=>csvCell(r[f])).join(','))].join('\r\n');}
