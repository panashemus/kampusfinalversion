import sharp from 'sharp';
import {UUID} from '@/lib/interconnect';
import {errorResponse,HttpError,requireUser} from '@/lib/server/auth';
import {canExportAttachment,cirklesMediaService,postMediaPath} from '@/lib/server/cirkles-media';

export const runtime = 'nodejs';

export async function GET(request:Request, {params}:{params:Promise<{id:string;index:string}>}) {
  try {
    const {id,index} = await params;
    if (!UUID.test(id) || !/^[0-3]$/.test(index)) throw new HttpError(404,'Attachment unavailable.');
    const {db} = await requireUser(request);
    const {data:visible,error:accessError} = await db.from('feed_preview')
      .select('visibility,public_approved,is_owner,moderation_status,attachment_count').eq('id',id).maybeSingle();
    if (accessError || !visible || visible.moderation_status !== 'approved' || Number(index)>=visible.attachment_count) throw new HttpError(404,'Attachment unavailable.');
    const forExport = new URL(request.url).searchParams.get('export') === '1';
    if (forExport && !canExportAttachment(visible)) throw new HttpError(403,'This attachment cannot be shared outside Kampus.');

    const service = cirklesMediaService();
    const {data:stored,error} = await service.from('feed_posts').select('images,user_id,visibility,public_approved')
      .eq('id',id).eq('moderation_status','approved').eq('visibility',visible.visibility)
      .eq('public_approved',visible.public_approved).maybeSingle();
    const reference = stored?.images?.[Number(index)];
    const path = !error && stored && typeof reference === 'string' ? postMediaPath(reference,stored.user_id) : null;
    if (!path) throw new HttpError(404,'Attachment unavailable.');
    const {data:blob,error:downloadError} = await service.storage.from('post_media').download(path);
    if (downloadError || !blob || blob.size > 5*1024*1024) throw new HttpError(404,'Attachment unavailable.');

    // Re-encode permitted raster formats. Never pass through embedded metadata or a storage URL.
    const image = sharp(Buffer.from(await blob.arrayBuffer()),{limitInputPixels:25_000_000});
    const {format} = await image.metadata();
    if (!format || !['jpeg','png','webp'].includes(format)) throw new HttpError(415,'Unsupported attachment format.');
    const bytes = await image.rotate().resize({width:1440,height:1440,fit:'inside',withoutEnlargement:true}).webp({quality:87}).toBuffer();
    return new Response(Uint8Array.from(bytes),{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  } catch (error) { return errorResponse(error); }
}
