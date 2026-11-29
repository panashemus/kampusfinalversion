'use client';
import {useEffect,useState,type ImgHTMLAttributes} from 'react';
import {resolveMediaUrls} from '@/lib/media';
import {fetchAttachment} from '@/lib/cirkles-attachments';
export default function SecureImage({src,alt='',...props}:ImgHTMLAttributes<HTMLImageElement>){
 const [resolved,setResolved]=useState<string>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;setResolved(undefined);setFailed(false);if(!src)return;
 if(src.startsWith('data:image/')||src.startsWith('blob:')||src.startsWith('/images/')){setResolved(src);return;}
 if(src.startsWith('/api/cirkles/media/')){
  const controller=new AbortController();let objectUrl='';
  void fetchAttachment(src,controller.signal).then(blob=>{
   if(!live)return;
   objectUrl=URL.createObjectURL(blob);setResolved(objectUrl);
  }).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 }
 const refresh=()=>resolveMediaUrls([src]).then(urls=>{if(live)setResolved(urls[0]);});void refresh();
 const timer=setInterval(refresh,240000);return()=>{live=false;clearInterval(timer);};},[src]);
 if(!resolved)return <span role="img" aria-label={failed?'Image unavailable':alt||'Loading image'} className={props.className}>{failed&&<span className="text-xs text-sage">Image unavailable</span>}</span>;
 // User media comes from a private Supabase bucket; URLs expire in five minutes.
 // eslint-disable-next-line @next/next/no-img-element
 return <img {...props} loading="lazy" src={resolved} alt={alt}/>;
}
