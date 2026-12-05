-- Kampus Kritic Precomputed Academic Intelligence System (v1)
-- Purely additive, non-destructive migration.
-- Preserves all existing Kritic quota RPCs (reserve_kritic_request, v2, v3,
-- release_failed_kritic_request_v2, reserve_gemini_attempt) and rollback safety.

-- 1. Server-side feature switch & library release configuration
CREATE TABLE IF NOT EXISTS public.kritic_runtime_config (
  id integer PRIMARY KEY CHECK (id = 1),
  curated_mode text NOT NULL DEFAULT 'allowlist'
    CHECK (curated_mode IN ('off', 'allowlist', 'shadow', 'on')),
  active_library_version text NOT NULL DEFAULT '2026-12-05.1',
  allowlisted_user_ids uuid[] NOT NULL DEFAULT ARRAY['d6d538f3-2623-483a-a8bd-c4fa25a01797']::uuid[],
  max_curated_daily_per_user integer NOT NULL DEFAULT 120 CHECK (max_curated_daily_per_user BETWEEN 10 AND 1000),
  max_curated_per_minute integer NOT NULL DEFAULT 20 CHECK (max_curated_per_minute BETWEEN 3 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.kritic_runtime_config (id, curated_mode, active_library_version)
VALUES (1, 'allowlist', '2026-12-05.1')
ON CONFLICT (id) DO NOTHING;

-- 2. Atomic validated academic research findings (server-side provenance & intellectual assets)
CREATE TABLE IF NOT EXISTS public.kritic_research_findings (
  id text PRIMARY KEY,
  institution_scope text NOT NULL,
  jurisdiction_scope text NOT NULL DEFAULT 'BW',
  programme_scope text NOT NULL DEFAULT 'ALL',
  module_code text NOT NULL,
  topic_scope text NOT NULL,
  academic_period text NOT NULL DEFAULT 'historical',
  finding_type text NOT NULL CHECK (finding_type IN (
    'course_structure',
    'assessment_insight',
    'misconception',
    'worked_example',
    'diagnostic_exercise',
    'teaching_strategy',
    'marking_mistake',
    'concept_relationship',
    'unresolved_uncertainty'
  )),
  research_question text NOT NULL,
  conclusion text NOT NULL,
  supporting_evidence text NOT NULL,
  counterevidence text NOT NULL DEFAULT '',
  uncertainties text NOT NULL DEFAULT '',
  alternative_interpretations text NOT NULL DEFAULT '',
  proposed_student_explanation text NOT NULL DEFAULT '',
  source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence_strength text NOT NULL CHECK (evidence_strength IN ('high', 'medium', 'low')),
  review_status text NOT NULL CHECK (review_status IN (
    'evidence_verified',
    'single_model_reviewed',
    'independently_reviewed',
    'disputed',
    'rejected'
  )),
  content_version text NOT NULL,
  last_reviewed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'held', 'rolled_back')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kritic_findings_module_pub
  ON public.kritic_research_findings (module_code, institution_scope, publication_status)
  WHERE publication_status = 'published';

-- 3. Systematic academic intent catalogue
CREATE TABLE IF NOT EXISTS public.kritic_academic_intents (
  id text PRIMARY KEY,
  scope_level text NOT NULL CHECK (scope_level IN ('institution', 'discipline', 'programme', 'module', 'topic')),
  institution_scope text NOT NULL DEFAULT 'ANY',
  discipline text NOT NULL DEFAULT 'GENERAL',
  module_code text,
  topic_scope text,
  canonical_label text NOT NULL,
  description text NOT NULL,
  prompt_patterns text[] NOT NULL DEFAULT '{}'::text[],
  synonyms text[] NOT NULL DEFAULT '{}'::text[],
  colloquial_patterns text[] NOT NULL DEFAULT '{}'::text[],
  required_conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  disqualifying_conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  frequency_source text NOT NULL DEFAULT 'predicted_common'
    CHECK (frequency_source IN ('predicted_common', 'observed_anonymized')),
  observed_count integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Curated versioned student-facing response variants
CREATE TABLE IF NOT EXISTS public.kritic_curated_responses (
  id text PRIMARY KEY,
  intent_id text NOT NULL REFERENCES public.kritic_academic_intents(id) ON DELETE RESTRICT,
  institution_scope text NOT NULL,
  jurisdiction_scope text NOT NULL DEFAULT 'BW',
  programme_scope text NOT NULL DEFAULT 'ALL',
  module_code text NOT NULL,
  topic_scope text NOT NULL DEFAULT 'GENERAL',
  applicable_period text NOT NULL DEFAULT 'historical_guidance',
  supported_phrases text[] NOT NULL DEFAULT '{}'::text[],
  required_conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  disqualifying_conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  teaching_approach text NOT NULL,
  student_response text NOT NULL,
  exercise_prompt text,
  exercise_solution text,
  finding_ids text[] NOT NULL DEFAULT '{}'::text[],
  source_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  student_provenance_label text NOT NULL,
  evidence_strength text NOT NULL CHECK (evidence_strength IN ('high', 'medium', 'low')),
  academic_review_status text NOT NULL CHECK (academic_review_status IN (
    'evidence_verified',
    'single_model_reviewed',
    'independently_reviewed',
    'disputed',
    'rejected'
  )),
  independent_review_status text NOT NULL DEFAULT 'pending_astra'
    CHECK (independent_review_status IN ('pending_astra', 'independently_reviewed', 'disputed', 'rejected')),
  content_version text NOT NULL,
  last_reviewed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  publication_status text NOT NULL DEFAULT 'draft'
    CHECK (publication_status IN ('draft', 'published', 'held', 'rolled_back')),
  rollback_parent_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kritic_responses_lookup
  ON public.kritic_curated_responses (module_code, intent_id, institution_scope, publication_status)
  WHERE publication_status = 'published';

CREATE INDEX IF NOT EXISTS idx_kritic_responses_phrases
  ON public.kritic_curated_responses USING gin (supported_phrases);

-- 5. Per-student non-repetition and teaching approach history
CREATE TABLE IF NOT EXISTS public.kritic_variant_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  response_id text NOT NULL,
  intent_id text NOT NULL,
  module_code text NOT NULL,
  teaching_approach text NOT NULL,
  content_version text NOT NULL,
  delivered_at timestamptz NOT NULL DEFAULT now(),
  feedback_signal smallint CHECK (feedback_signal IN (-1, 1))
);

CREATE INDEX IF NOT EXISTS idx_kritic_variant_history_user_scope
  ON public.kritic_variant_history (user_id, module_code, intent_id, delivered_at DESC);

-- 6. Idempotent request cache (prevents duplicate messages, duplicate quota debits, and double variant rotation)
CREATE TABLE IF NOT EXISTS public.kritic_request_idempotency (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL,
  routing_path text NOT NULL,
  response_id text,
  response_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_kritic_idempotency_created
  ON public.kritic_request_idempotency (created_at);

-- 7. Curated interaction anti-abuse burst ledger (completely separate from AI quota counters)
CREATE TABLE IF NOT EXISTS public.kritic_curated_bursts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_kritic_curated_bursts_user_at
  ON public.kritic_curated_bursts (user_id, at DESC);

-- 8. Privacy-conscious aggregate telemetry (no prompts, coursework, or student identities)
CREATE TABLE IF NOT EXISTS public.kritic_telemetry_events (
  id bigserial PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  routing_path text NOT NULL CHECK (routing_path IN (
    'curated_direct',
    'curated_shadow_hit',
    'curated_live_personalized',
    'live_substantial',
    'live_fallback',
    'outage_curated_rescue',
    'system_status'
  )),
  decision_reason text NOT NULL,
  institution_scope text,
  module_code text,
  intent_id text,
  response_id text,
  content_version text,
  teaching_approach text,
  variant_repeated boolean NOT NULL DEFAULT false,
  provider_model text,
  provider_attempts_avoided integer NOT NULL DEFAULT 0,
  retrieval_latency_ms integer NOT NULL DEFAULT 0,
  total_latency_ms integer NOT NULL DEFAULT 0,
  fallback_triggered boolean NOT NULL DEFAULT false,
  error_category text,
  feedback_rating smallint CHECK (feedback_rating IN (-1, 1))
);

CREATE INDEX IF NOT EXISTS idx_kritic_telemetry_occurred
  ON public.kritic_telemetry_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_kritic_telemetry_path_module
  ON public.kritic_telemetry_events (routing_path, module_code, occurred_at DESC);

-- 9. Privacy-safe research priority queue (aggregated demand & quality gaps)
CREATE TABLE IF NOT EXISTS public.kritic_research_queue (
  id text PRIMARY KEY,
  module_code text NOT NULL,
  institution_scope text NOT NULL DEFAULT 'ANY',
  intent_category text NOT NULL,
  gap_reason text NOT NULL CHECK (gap_reason IN (
    'uncovered_module',
    'uncovered_intent',
    'weak_coverage',
    'poor_feedback',
    'outdated_finding',
    'rejected_match_pattern',
    'repeated_misunderstanding'
  )),
  occurrence_count integer NOT NULL DEFAULT 1,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  priority_score integer NOT NULL DEFAULT 10,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_research', 'resolved'))
);

-- 10. Additive provenance columns on kritic_messages (preserves exact delivered text & continuity)
ALTER TABLE public.kritic_messages
  ADD COLUMN IF NOT EXISTS routing_path text,
  ADD COLUMN IF NOT EXISTS curated_response_id text,
  ADD COLUMN IF NOT EXISTS curated_content_version text,
  ADD COLUMN IF NOT EXISTS teaching_approach text,
  ADD COLUMN IF NOT EXISTS request_idempotency_key text,
  ADD COLUMN IF NOT EXISTS feedback_rating smallint CHECK (feedback_rating IN (-1, 1));

-- 11. Strict RLS & privilege lockdown on all new tables
ALTER TABLE public.kritic_runtime_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_research_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_academic_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_curated_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_variant_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_request_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_curated_bursts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_telemetry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kritic_research_queue ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON
  public.kritic_runtime_config,
  public.kritic_research_findings,
  public.kritic_academic_intents,
  public.kritic_curated_responses,
  public.kritic_variant_history,
  public.kritic_request_idempotency,
  public.kritic_curated_bursts,
  public.kritic_telemetry_events,
  public.kritic_research_queue
FROM public, anon, authenticated;

-- 12. Separate anti-abuse rate limiter for direct curated interactions
-- NEVER touches kritic:<uid>, kritic:global, kritic_reservations, or gemini_attempts.
CREATE OR REPLACE FUNCTION public.reserve_kritic_curated_interaction()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  daily text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  t timestamptz := clock_timestamp();
  max_daily integer := 120;
  max_rpm integer := 20;
  burst_count integer := 0;
  daily_used integer := 0;
BEGIN
  IF uid IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = uid AND verified AND email_verified
  ) THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'unverified');
  END IF;

  SELECT max_curated_daily_per_user, max_curated_per_minute
    INTO max_daily, max_rpm
    FROM public.kritic_runtime_config
   WHERE id = 1;

  max_daily := coalesce(max_daily, 120);
  max_rpm := coalesce(max_rpm, 20);

  -- Verified owner keeps anti-abuse burst check relaxed only on daily cap
  IF public.has_unlimited_kritic_requests() THEN
    RETURN jsonb_build_object('allowed', true, 'unlimited', true, 'daily_remaining', null);
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('kampus.kritic.curated.' || uid::text));

  DELETE FROM public.kritic_curated_bursts
   WHERE user_id = uid AND at <= t - interval '60 seconds';

  SELECT count(*) INTO burst_count
    FROM public.kritic_curated_bursts
   WHERE user_id = uid AND at > t - interval '60 seconds';

  IF burst_count >= max_rpm THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'rate_limited_minute');
  END IF;

  INSERT INTO public.request_budgets(scope, bucket, used)
  VALUES ('kritic_curated:' || uid::text, daily, 0)
  ON CONFLICT DO NOTHING;

  SELECT used INTO daily_used
    FROM public.request_budgets
   WHERE scope = 'kritic_curated:' || uid::text AND bucket = daily
   FOR UPDATE;

  IF daily_used >= max_daily THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'rate_limited_daily');
  END IF;

  UPDATE public.request_budgets
     SET used = used + 1
   WHERE scope = 'kritic_curated:' || uid::text AND bucket = daily;

  INSERT INTO public.kritic_curated_bursts(user_id, at) VALUES (uid, t);

  RETURN jsonb_build_object(
    'allowed', true,
    'unlimited', false,
    'daily_remaining', greatest(0, max_daily - (daily_used + 1))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_kritic_curated_interaction() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_kritic_curated_interaction() TO authenticated;

-- 13. Student usefulness feedback RPC (only for own assistant messages)
CREATE OR REPLACE FUNCTION public.submit_kritic_message_feedback(p_message_id uuid, p_rating smallint)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  msg public.kritic_messages;
BEGIN
  IF uid IS NULL OR p_rating NOT IN (-1, 1) THEN
    RETURN false;
  END IF;

  UPDATE public.kritic_messages
     SET feedback_rating = p_rating
   WHERE id = p_message_id
     AND user_id = uid
     AND role = 'assistant'
  RETURNING * INTO msg;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF msg.curated_response_id IS NOT NULL THEN
    UPDATE public.kritic_variant_history
       SET feedback_signal = p_rating
     WHERE id = (
       SELECT id FROM public.kritic_variant_history
       WHERE user_id = uid AND response_id = msg.curated_response_id
       ORDER BY delivered_at DESC
       LIMIT 1
     );

    INSERT INTO public.kritic_telemetry_events(
      routing_path, decision_reason, response_id, content_version, teaching_approach, feedback_rating
    ) VALUES (
      coalesce(msg.routing_path, 'curated_direct'),
      'student_feedback',
      msg.curated_response_id,
      msg.curated_content_version,
      msg.teaching_approach,
      p_rating
    );

    IF p_rating = -1 THEN
      INSERT INTO public.kritic_research_queue(id, module_code, intent_category, gap_reason, occurrence_count, priority_score)
      VALUES ('fb:' || msg.curated_response_id, 'REVIEW', msg.curated_response_id, 'poor_feedback', 1, 25)
      ON CONFLICT (id) DO UPDATE
        SET occurrence_count = public.kritic_research_queue.occurrence_count + 1,
            last_seen_at = now(),
            priority_score = least(100, public.kritic_research_queue.priority_score + 10);
    END IF;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_kritic_message_feedback(uuid, smallint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_kritic_message_feedback(uuid, smallint) TO authenticated;

-- 14. Admin telemetry summary RPC (extends existing AdminDashboard, zero student PII)
CREATE OR REPLACE FUNCTION public.kritic_intelligence_telemetry_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  cfg jsonb;
  paths jsonb;
  modules jsonb;
  queue_items jsonb;
  p95_ms numeric;
  avoided bigint;
  repeat_rate numeric;
BEGIN
  IF NOT public.is_kampus_admin() THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'curated_mode', curated_mode,
    'active_library_version', active_library_version,
    'allowlist_count', coalesce(array_length(allowlisted_user_ids, 1), 0),
    'updated_at', updated_at
  ) INTO cfg
  FROM public.kritic_runtime_config WHERE id = 1;

  SELECT coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO paths
  FROM (
    SELECT routing_path, count(*) AS events,
           coalesce(sum(provider_attempts_avoided), 0) AS provider_attempts_avoided,
           count(*) FILTER (WHERE fallback_triggered) AS fallbacks
    FROM public.kritic_telemetry_events
    WHERE occurred_at > now() - interval '24 hours'
    GROUP BY routing_path
    ORDER BY events DESC
  ) t;

  SELECT coalesce(jsonb_agg(row_to_json(m)), '[]'::jsonb) INTO modules
  FROM (
    SELECT coalesce(module_code, 'GENERAL') AS module_code,
           count(*) AS events,
           count(*) FILTER (WHERE routing_path = 'curated_direct') AS curated_hits
    FROM public.kritic_telemetry_events
    WHERE occurred_at > now() - interval '7 days'
    GROUP BY coalesce(module_code, 'GENERAL')
    ORDER BY events DESC
    LIMIT 15
  ) m;

  SELECT percentile_cont(0.95) WITHIN GROUP (ORDER BY retrieval_latency_ms)
    INTO p95_ms
    FROM public.kritic_telemetry_events
   WHERE routing_path = 'curated_direct' AND occurred_at > now() - interval '7 days';

  SELECT coalesce(sum(provider_attempts_avoided), 0)
    INTO avoided
    FROM public.kritic_telemetry_events
   WHERE occurred_at > now() - interval '24 hours';

  SELECT CASE WHEN count(*) = 0 THEN 0
              ELSE round((count(*) FILTER (WHERE variant_repeated))::numeric / count(*)::numeric, 4)
         END
    INTO repeat_rate
    FROM public.kritic_telemetry_events
   WHERE routing_path = 'curated_direct' AND occurred_at > now() - interval '7 days';

  SELECT coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb) INTO queue_items
  FROM (
    SELECT id, module_code, intent_category, gap_reason, occurrence_count, priority_score, status
    FROM public.kritic_research_queue
    WHERE status <> 'resolved'
    ORDER BY priority_score DESC, occurrence_count DESC
    LIMIT 10
  ) q;

  RETURN jsonb_build_object(
    'config', cfg,
    'last_24h_paths', paths,
    'last_7d_modules', modules,
    'curated_retrieval_p95_ms', coalesce(round(p95_ms::numeric, 1), 0),
    'provider_attempts_avoided_24h', avoided,
    'variant_repeat_rate_7d', coalesce(repeat_rate, 0),
    'research_queue', queue_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.kritic_intelligence_telemetry_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kritic_intelligence_telemetry_summary() TO authenticated;

-- 15. Instant server-side feature-switch rollback RPC (admin only)
CREATE OR REPLACE FUNCTION public.kritic_set_runtime_mode(p_mode text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_kampus_admin() THEN
    RETURN false;
  END IF;
  IF p_mode NOT IN ('off', 'allowlist', 'shadow', 'on') THEN
    RETURN false;
  END IF;
  UPDATE public.kritic_runtime_config
     SET curated_mode = p_mode, updated_at = now()
   WHERE id = 1;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.kritic_set_runtime_mode(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kritic_set_runtime_mode(text) TO authenticated;
