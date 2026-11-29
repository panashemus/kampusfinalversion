import {authHeaders} from './supabase';

export function attachmentUrls(postId:string,count:number) {
  return Array.from({length:Math.min(4,count)},(_,index)=>`/api/cirkles/media/${postId}/${index}`);
}

export async function fetchAttachment(url:string, signal:AbortSignal, forExport=false) {
  if(!/^\/api\/cirkles\/media\/[0-9a-f-]{36}\/[0-3]$/i.test(url)) throw Error('Attachment unavailable.');
  const response=await fetch(url+(forExport?'?export=1':''),{headers:await authHeaders(),cache:'no-store',signal});
  if(!response.ok || response.headers.get('content-type')!=='image/webp') throw Error('Attachment unavailable.');
  return response.blob();
}

export function attachmentDataUrl(blob:Blob) {
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Could not read attachment.'));
    reader.onerror=()=>reject(Error('Could not read attachment.'));
    reader.readAsDataURL(blob);
  });
}
