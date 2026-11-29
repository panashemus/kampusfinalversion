import assert from 'node:assert/strict';
import {fixtureDatabase,asRole} from './database.mjs';

const {db,ids}=await fixtureDatabase();
try {
  const ref=`https://storage.example.test/storage/v1/object/public/post_media/${ids.a}/photo.png`;
  await db.query('UPDATE feed_posts SET images=ARRAY[$2] WHERE id=$1',[ids.post,ref]);
  await db.query('UPDATE feed_posts SET public_approved=true WHERE id=$1',[ids.post]);
  const read=(role,id,post)=>asRole(db,role,id,'SELECT user_id, images, attachment_count FROM feed_preview WHERE id=$1',[post]);
  assert.deepEqual(await read('authenticated',ids.b,ids.post),[{user_id:null,images:[],attachment_count:0}]);
  assert.deepEqual(await read('authenticated',ids.a,ids.post),[{user_id:null,images:[],attachment_count:1}]);

  const payload={text:'Local attachment persistence fixture.',category:'General',post_kind:'confession',visibility:'campus',images:[ref],show_attachments:true};
  await asRole(db,'service_role',null,'SELECT cirkles_reserve_attempt($1,$2)',[ids.a,'post']);
  const [post]=await asRole(db,'service_role',null,'SELECT cirkles_submit($1,$2,$3::jsonb,$4) AS id',[ids.a,'post',JSON.stringify(payload),'deterministic']);
  assert.deepEqual(await read('authenticated',ids.b,post.id),[{user_id:null,images:[],attachment_count:1}]);
  assert.deepEqual(await read('anon',null,post.id),[]);
  assert.deepEqual((await db.query('SELECT images FROM feed_posts WHERE id=$1',[post.id])).rows,[{images:[ref]}]);
  await db.query("UPDATE feed_posts SET moderation_status='blocked' WHERE id=$1",[post.id]);
  assert.deepEqual(await read('authenticated',ids.b,post.id),[]);
  assert.deepEqual(await read('authenticated',ids.a,post.id),[{user_id:null,images:[],attachment_count:0}]);
  console.log('PASS saved attachment references, legacy anonymity, authorized photo counts and blocked/guest denial');
} finally { await db.close(); }
