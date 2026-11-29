-- Private interest collection. Public writes go through validated server endpoint.
CREATE FUNCTION public.is_expansion_owner() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=auth.uid()
 AND u.id='d6d538f3-2623-483a-a8bd-c4fa25a01797'::uuid
 AND lower(u.email)='musungwa60@gmail.com' AND u.email_confirmed_at IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION public.is_expansion_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_expansion_owner() TO authenticated;

CREATE TABLE public.expansion_responses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 respondent_key text NOT NULL CHECK(length(respondent_key)=64),
 country_code text NOT NULL CHECK(country_code ~ '^[A-Z]{2}$'),
 city text NOT NULL CHECK(length(city) BETWEEN 1 AND 120),
 institution text NOT NULL CHECK(length(institution) BETWEEN 1 AND 240),
 institution_listed boolean NOT NULL DEFAULT false,
 comments text NOT NULL DEFAULT '' CHECK(length(comments)<=1500),
 email text CHECK(email IS NULL OR length(email) BETWEEN 3 AND 254),
 updates_consent boolean NOT NULL DEFAULT false,
 consent_at timestamptz,
 privacy_version text NOT NULL DEFAULT '2026-11-29',
 UNIQUE(respondent_key,country_code,city,institution),
 CHECK((updates_consent AND email IS NOT NULL AND consent_at IS NOT NULL)
 OR (NOT updates_consent AND email IS NULL AND consent_at IS NULL))
);
CREATE UNIQUE INDEX expansion_response_normalized_duplicate ON public.expansion_responses(respondent_key,country_code,lower(city),lower(institution));
CREATE INDEX expansion_response_dates ON public.expansion_responses(created_at DESC);
CREATE INDEX expansion_response_country ON public.expansion_responses(country_code,created_at DESC);
ALTER TABLE public.expansion_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expansion_responses FROM anon,authenticated;
GRANT SELECT ON public.expansion_responses TO authenticated;
GRANT ALL ON public.expansion_responses TO service_role;
CREATE POLICY expansion_owner_read ON public.expansion_responses FOR SELECT TO authenticated USING ((SELECT public.is_expansion_owner()));

CREATE TABLE public.expansion_rate_limits (
 key text PRIMARY KEY CHECK(length(key)=64), window_start timestamptz NOT NULL, used integer NOT NULL
);
ALTER TABLE public.expansion_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.expansion_rate_limits FROM anon,authenticated;
GRANT ALL ON public.expansion_rate_limits TO service_role;

CREATE FUNCTION public.expansion_reserve_attempt(bucket text, quota integer DEFAULT 8) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 -- Atomic increment prevents concurrent requests bypassing the hourly quota.
 INSERT INTO public.expansion_rate_limits(key,window_start,used) VALUES(bucket,now(),1)
 ON CONFLICT(key) DO UPDATE SET
 used=CASE WHEN expansion_rate_limits.window_start<now()-interval '1 hour' THEN 1 ELSE expansion_rate_limits.used+1 END,
 window_start=CASE WHEN expansion_rate_limits.window_start<now()-interval '1 hour' THEN now() ELSE expansion_rate_limits.window_start END
 RETURNING used INTO n;
 DELETE FROM public.expansion_rate_limits WHERE window_start<now()-interval '2 days';
 RETURN n<=least(greatest(quota,1),120);
END;
$$;
REVOKE ALL ON FUNCTION public.expansion_reserve_attempt(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expansion_reserve_attempt(text,integer) TO service_role;
