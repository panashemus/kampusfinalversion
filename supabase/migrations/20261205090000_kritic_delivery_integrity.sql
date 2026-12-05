-- Short-lived delivery ownership across server instances. Opaque tokens only.
CREATE TABLE public.kritic_delivery_leases (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token uuid NOT NULL,
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.kritic_delivery_leases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kritic_delivery_leases FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kritic_delivery_leases TO service_role;

CREATE FUNCTION public.claim_kritic_delivery(p_user_id uuid, p_token uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  INSERT INTO public.kritic_delivery_leases AS lease(user_id, token, expires_at)
  VALUES (p_user_id, p_token, clock_timestamp() + interval '90 seconds')
  ON CONFLICT (user_id) DO UPDATE
    SET token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
    WHERE lease.expires_at <= clock_timestamp();
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_kritic_delivery(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_kritic_delivery(uuid, uuid) TO service_role;

CREATE FUNCTION public.release_kritic_delivery(p_user_id uuid, p_token uuid)
RETURNS void LANGUAGE sql SET search_path = '' AS $$
  DELETE FROM public.kritic_delivery_leases WHERE user_id = p_user_id AND token = p_token;
$$;
REVOKE ALL ON FUNCTION public.release_kritic_delivery(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_kritic_delivery(uuid, uuid) TO service_role;

-- A cache hit is valid for 24 hours. Bound physical retention as well.
SELECT cron.schedule('kritic-prune-delivery-cache', '*/10 * * * *', $job$
  DELETE FROM public.kritic_request_idempotency WHERE created_at < now() - interval '24 hours';
  DELETE FROM public.kritic_delivery_leases WHERE expires_at <= now();
  DELETE FROM public.kritic_curated_bursts WHERE at < now() - interval '1 day';
$job$);

-- Chat messages may be created by their author. Attribute telemetry only to
-- the server-generated receipt for that exact delivery.
CREATE OR REPLACE FUNCTION public.submit_kritic_message_feedback(p_message_id uuid, p_rating smallint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  delivery public.kritic_variant_history;
  prior_rating smallint;
  votes integer;
BEGIN
  IF uid IS NULL OR p_rating IS NULL OR p_rating NOT IN (-1, 1) THEN RETURN false; END IF;
  SELECT feedback_rating INTO prior_rating FROM public.kritic_messages
    WHERE id = p_message_id AND user_id = uid AND role = 'assistant' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF prior_rating IS NOT DISTINCT FROM p_rating THEN RETURN true; END IF;
  UPDATE public.kritic_messages SET feedback_rating = p_rating WHERE id = p_message_id;
  SELECT * INTO delivery FROM public.kritic_variant_history WHERE id = p_message_id AND user_id = uid;
  IF NOT FOUND THEN RETURN true; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('kritic.feedback.' || delivery.response_id));
  UPDATE public.kritic_variant_history SET feedback_signal = p_rating WHERE id = delivery.id;
  INSERT INTO public.kritic_telemetry_events(routing_path,decision_reason,response_id,content_version,teaching_approach,feedback_rating)
    VALUES ('curated_direct','student_feedback',delivery.response_id,delivery.content_version,delivery.teaching_approach,p_rating);
  SELECT count(*)::integer INTO votes FROM public.kritic_variant_history
    WHERE response_id = delivery.response_id AND feedback_signal = -1;
  IF votes > 0 THEN
    INSERT INTO public.kritic_research_queue(id,module_code,intent_category,gap_reason,occurrence_count,priority_score)
      VALUES ('fb:' || delivery.response_id,delivery.module_code,delivery.response_id,'poor_feedback',votes,least(100,15+10*votes))
      ON CONFLICT (id) DO UPDATE SET occurrence_count=EXCLUDED.occurrence_count,
        priority_score=EXCLUDED.priority_score, last_seen_at=now();
  ELSE
    UPDATE public.kritic_research_queue SET occurrence_count=0, priority_score=0,last_seen_at=now()
      WHERE id='fb:' || delivery.response_id;
  END IF;
  RETURN true;
END;
$$;
