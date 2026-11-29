import {createClient} from '@supabase/supabase-js';
import {HttpError} from './auth';

export function postMediaPath(reference: string, owner: string, storageUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  if (!storageUrl) return null;
  try {
    const url = new URL(reference);
    const prefix = `/storage/v1/object/public/post_media/${owner}/`;
    if (url.origin !== new URL(storageUrl).origin || url.search || url.hash || !url.pathname.startsWith(prefix)) return null;
    const name = url.pathname.slice(prefix.length);
    return /^[a-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(name) ? `${owner}/${name}` : null;
  } catch { return null; }
}

export function cirklesMediaService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HttpError(503, 'Attachments are temporarily unavailable.');
  return createClient(url, key, {auth:{persistSession:false,autoRefreshToken:false}});
}

export function canExportAttachment(post: {visibility:string; public_approved:boolean; is_owner:boolean; moderation_status:string}) {
  return post.moderation_status === 'approved' && (
    (post.visibility === 'public' && post.public_approved) || (post.visibility === 'campus' && post.is_owner)
  );
}
