BEGIN;
-- Do not expose historical anonymous photos to people who could not see them before.
ALTER TABLE public.feed_posts ADD COLUMN show_attachments boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW public.feed_preview WITH (security_barrier=true) AS
 SELECT p.id,p.category,p.text,p.upvotes,p.created_at,p.is_anonymous,p.is_blasted,p.impact_score,
 p.visibility,p.public_approved,p.institution,
 CASE WHEN p.is_anonymous THEN NULL::uuid ELSE p.user_id END AS user_id,
 CASE WHEN p.is_anonymous THEN 'Anonymous' ELSE coalesce(nullif(u.username,''),'Student') END AS author_name,
 (auth.uid()=p.user_id) AS is_owner,
 CASE WHEN auth.uid() IS NOT NULL AND NOT p.is_anonymous THEN p.images ELSE ARRAY[]::text[] END AS images,
 CASE WHEN p.is_anonymous THEN NULL::text ELSE u.avatar_url END AS avatar_url,
 p.circle_slug,p.story_prompt,p.moderation_status,
 ((greatest(p.upvotes,0)+least(greatest(coalesce(p.impact_score,0),0),25)+1)::double precision /
 power(greatest(extract(epoch FROM(now()-p.created_at))/3600,0)+2,1.35)) AS cirkles_hot_score,
 CASE WHEN auth.uid() IS NOT NULL AND p.moderation_status='approved'
      AND (NOT p.is_anonymous OR p.show_attachments OR p.user_id=auth.uid())
      THEN least(4,coalesce(cardinality(p.images),0)) ELSE 0 END AS attachment_count
 FROM public.feed_posts p LEFT JOIN public.profiles u ON u.id=p.user_id WHERE public.can_read_post(p.id);
CREATE OR REPLACE FUNCTION public.cirkles_submit(actor uuid,kind text,payload jsonb,review_mode text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid; parent public.feed_posts; body text:=trim(payload->>'text'); inst text; hash text;
BEGIN
 IF actor IS NULL OR kind NOT IN ('post','comment') OR review_mode NOT IN ('deterministic','semantic','deterministic_fallback') OR NOT EXISTS(
 SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id WHERE p.id=actor AND p.verified AND p.email_verified AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Verified membership required'; END IF;
 IF body IS NULL OR length(body)<(CASE WHEN kind='post' THEN 5 ELSE 2 END) OR length(body)>(CASE WHEN kind='post' THEN 4000 ELSE 2000 END) THEN RAISE EXCEPTION 'Invalid content'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.cirkles_budgets b WHERE b.actor=cirkles_submit.actor AND b.kind=cirkles_submit.kind AND b.last_attempt>now()-interval '1 minute') THEN RAISE EXCEPTION 'Reservation required'; END IF;
 hash:=md5(lower(regexp_replace(body,'\s+',' ','g'))||':'||coalesce(payload->>'post_id',''));
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text||kind||hash,0));
 DELETE FROM private.cirkles_duplicates d WHERE d.actor=cirkles_submit.actor AND d.kind=cirkles_submit.kind AND d.content_hash=hash AND d.created_at<now()-interval '15 minutes';
 IF EXISTS(SELECT 1 FROM private.cirkles_duplicates d WHERE d.actor=cirkles_submit.actor AND d.kind=cirkles_submit.kind AND d.content_hash=hash) THEN RAISE EXCEPTION 'Duplicate content'; END IF;
 IF kind='post' THEN
  IF payload->>'category' NOT IN ('Academic','Housing','Tech','General','Textbooks','Beauty') OR payload->>'visibility' NOT IN ('campus','public') OR payload->>'post_kind' NOT IN ('question','confession') THEN RAISE EXCEPTION 'Invalid post options'; END IF;
  SELECT university INTO inst FROM public.profiles WHERE id=actor;
  INSERT INTO public.feed_posts(user_id,category,text,images,visibility,institution,post_kind,circle_slug,story_prompt,moderation_status,moderation_mode,show_attachments)
  VALUES(actor,payload->>'category',body,ARRAY(SELECT jsonb_array_elements_text(coalesce(payload->'images','[]'::jsonb))),payload->>'visibility',inst,
   CASE WHEN payload->>'circle_slug'='confessions' THEN 'confession' ELSE payload->>'post_kind' END,payload->>'circle_slug',payload->>'story_prompt','approved',review_mode,coalesce(payload->'show_attachments'='true'::jsonb,false)) RETURNING id INTO result;
 ELSE
  SELECT * INTO parent FROM public.feed_posts WHERE id=(payload->>'post_id')::uuid;
  IF NOT FOUND OR parent.moderation_status<>'approved' OR NOT(parent.user_id=actor OR parent.visibility='campus' OR (parent.visibility='public' AND parent.public_approved)) THEN RAISE EXCEPTION 'Parent unavailable'; END IF;
  INSERT INTO public.feed_comments(post_id,user_id,text,moderation_mode) VALUES(parent.id,actor,body,review_mode) RETURNING id INTO result;
 END IF;
 INSERT INTO private.cirkles_duplicates(actor,kind,content_hash) VALUES(actor,kind,hash);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.cirkles_submit(uuid,text,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cirkles_submit(uuid,text,jsonb,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
