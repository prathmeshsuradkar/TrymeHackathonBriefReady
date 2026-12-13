-- BriefReady Migration 002 (Non-Destructive)
-- Adds:
--   1. AI origin & Skeptic metadata columns on briefs
--   2. Persistent scope_change_requests table with lifecycle & RLS
--   3. Atomic increment_rate_limit() PostgreSQL RPC
--   4. purge_expired_briefs() cleanup helper

-- 1. Brief AI processing metadata columns
ALTER TABLE public.briefs
  ADD COLUMN IF NOT EXISTS provider_used text NOT NULL DEFAULT 'rules'
    CHECK (provider_used IN ('llm_primary','llm_failover','rules','human')),
  ADD COLUMN IF NOT EXISTS redactions_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS skeptic_rejected_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS skeptic_downgraded_count integer NOT NULL DEFAULT 0;

-- 2. Persistent Scope Shield Change Requests (BE-8, BE-11)
CREATE TABLE IF NOT EXISTS public.scope_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  signed_version_number integer NOT NULL,
  new_request_text text NOT NULL,
  comparison_result jsonb NOT NULL,
  out_of_scope_count integer NOT NULL DEFAULT 0,
  modified_count integer NOT NULL DEFAULT 0,
  in_scope_count integer NOT NULL DEFAULT 0,
  change_request_note text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','proposed','accepted','rejected')),
  developer_confirmed_at timestamptz NULL,
  client_responded_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scope_change_requests_brief
  ON public.scope_change_requests(brief_id, created_at DESC);

ALTER TABLE public.scope_change_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "scope_change_requests_own_brief" ON public.scope_change_requests;
CREATE POLICY "scope_change_requests_own_brief" ON public.scope_change_requests
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

-- 3. Atomic sliding/fixed-window rate limit counter (BE-9)
CREATE OR REPLACE FUNCTION public.increment_rate_limit(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS TABLE(allowed boolean, remaining integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_next_reset timestamptz := v_now + make_interval(secs => p_window_seconds);
  v_count integer;
  v_reset timestamptz;
BEGIN
  INSERT INTO public.rate_limits (bucket_key, request_count, window_reset_at)
  VALUES (p_bucket_key, 1, v_next_reset)
  ON CONFLICT (bucket_key) DO UPDATE
    SET request_count = CASE
          WHEN public.rate_limits.window_reset_at <= v_now THEN 1
          ELSE public.rate_limits.request_count + 1
        END,
        window_reset_at = CASE
          WHEN public.rate_limits.window_reset_at <= v_now THEN v_next_reset
          ELSE public.rate_limits.window_reset_at
        END
  RETURNING request_count, window_reset_at INTO v_count, v_reset;

  RETURN QUERY
  SELECT
    (v_count <= p_limit) AS allowed,
    GREATEST(0, p_limit - v_count) AS remaining,
    v_reset AS reset_at;
END;
$$;

-- 4. Expired brief & expired share-link cleanup helper (BE-9)
CREATE OR REPLACE FUNCTION public.purge_expired_briefs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  DELETE FROM public.briefs
  WHERE expires_at IS NOT NULL AND expires_at <= now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.analysis_cache
  WHERE expires_at <= now();

  RETURN v_deleted;
END;
$$;
