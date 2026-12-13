-- BriefReady Initial Schema Migration (M4 / Part 5)
-- Tables: profiles, briefs, items, questions, replies, milestones, milestone_items,
--         versions, audit_log, share_links, analysis_cache, rate_limits

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  company_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Auto-create profile on Supabase Auth signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. briefs
CREATE TABLE IF NOT EXISTS public.briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  original_text text NOT NULL,
  project_type text NOT NULL CHECK (project_type IN ('website','mobile_app','logo','video','general')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','awaiting_client','client_approved','approved_locked','archived')),
  risk_score integer NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
  risk_level text NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low','medium','high')),
  settled_count integer NOT NULL DEFAULT 0,
  total_decisions integer NOT NULL DEFAULT 0,
  brief_sections jsonb NOT NULL DEFAULT '{}'::jsonb,
  version integer NOT NULL DEFAULT 1,
  approved_version integer NULL,
  client_approved_at timestamptz NULL,
  developer_approved_at timestamptz NULL,
  expires_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_briefs_user_updated ON public.briefs(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_briefs_status ON public.briefs(status);

-- 3. items
CREATE TABLE IF NOT EXISTS public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('Confirmed','Unclear','Missing')),
  category text NOT NULL CHECK (category IN ('deliverable','feature','constraint','date','responsibility','decision','ambiguity','scope_change')),
  label text NOT NULL,
  quote text NOT NULL DEFAULT '',
  start_offset integer NULL CHECK (start_offset >= 0),
  end_offset integer NULL CHECK (end_offset >= start_offset),
  source text NOT NULL CHECK (source IN ('QUOTE','KB','CLIENT','USER')),
  origin text NOT NULL CHECK (origin IN ('llm_primary','llm_failover','rules','human')),
  hint text NOT NULL DEFAULT '',
  section_key text NULL,
  is_edited boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_no_kb_confirmed CHECK ((status <> 'Confirmed') OR (source IN ('QUOTE','CLIENT','USER')))
);

CREATE INDEX IF NOT EXISTS idx_items_brief_status ON public.items(brief_id, status);
CREATE INDEX IF NOT EXISTS idx_items_brief_category ON public.items(brief_id, category);

-- 4. questions
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  item_id uuid NULL REFERENCES public.items(id) ON DELETE SET NULL,
  question_text text NOT NULL,
  vague_term text NULL,
  priority_rank integer NOT NULL DEFAULT 1,
  decision_weight numeric(4,2) NOT NULL DEFAULT 1.0,
  possible_readings jsonb NOT NULL DEFAULT '[]'::jsonb,
  one_tap_options jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','contradiction','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_brief_rank ON public.questions(brief_id, priority_rank);

-- 5. share_links (created before replies because replies references share_links)
CREATE TABLE IF NOT EXISTS public.share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,
  code_prefix text NOT NULL,
  label text NOT NULL DEFAULT 'Client Review Link',
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NULL,
  last_accessed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_share_links_brief ON public.share_links(brief_id);

-- 6. replies
CREATE TABLE IF NOT EXISTS public.replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  share_link_id uuid NULL REFERENCES public.share_links(id) ON DELETE SET NULL,
  client_label text NOT NULL DEFAULT 'Client',
  answer_text text NOT NULL,
  selected_reading_id text NULL,
  is_contradiction boolean NOT NULL DEFAULT false,
  contradiction_note text NULL,
  created_item_id uuid NULL REFERENCES public.items(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_replies_brief ON public.replies(brief_id, created_at DESC);

-- 7. milestones
CREATE TABLE IF NOT EXISTS public.milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  due_date date NULL,
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','awaiting_approval','completed')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  developer_update text NOT NULL DEFAULT '',
  client_approved boolean NOT NULL DEFAULT false,
  client_approved_at timestamptz NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_milestones_brief ON public.milestones(brief_id, created_at ASC);

-- 8. milestone_items
CREATE TABLE IF NOT EXISTS public.milestone_items (
  milestone_id uuid NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  PRIMARY KEY (milestone_id, item_id)
);

-- 9. versions
CREATE TABLE IF NOT EXISTS public.versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  summary text NOT NULL,
  snapshot jsonb NOT NULL,
  approval_state text NOT NULL DEFAULT 'draft' CHECK (approval_state IN ('draft','client_approved','locked_approved','superseded')),
  created_by_type text NOT NULL CHECK (created_by_type IN ('developer','client','agent','system')),
  created_by_label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brief_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_versions_brief ON public.versions(brief_id, version_number DESC);

-- Prevent modifying locked_approved versions
CREATE OR REPLACE FUNCTION public.protect_locked_versions()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.approval_state = 'locked_approved' THEN
    RAISE EXCEPTION 'Locked approved version % cannot be modified or deleted', OLD.version_number;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_locked_versions ON public.versions;
CREATE TRIGGER trg_protect_locked_versions
  BEFORE UPDATE OR DELETE ON public.versions
  FOR EACH ROW
  WHEN (OLD.approval_state = 'locked_approved')
  EXECUTE FUNCTION public.protect_locked_versions();

-- 10. audit_log (append-only)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.briefs(id) ON DELETE CASCADE,
  actor_type text NOT NULL CHECK (actor_type IN ('developer','client','agent','system')),
  actor_label text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid NULL,
  before_value jsonb NULL,
  after_value jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_brief ON public.audit_log(brief_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_log is append-only and cannot be updated';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_no_update ON public.audit_log;
CREATE TRIGGER trg_audit_log_no_update
  BEFORE UPDATE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- Supporting tables: analysis_cache & rate_limits
CREATE TABLE IF NOT EXISTS public.analysis_cache (
  cache_key text PRIMARY KEY,
  result_json jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_key text PRIMARY KEY,
  request_count integer NOT NULL DEFAULT 1,
  window_reset_at timestamptz NOT NULL
);

-- =====================================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestone_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Profiles: developer reads/updates own profile only
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid());

-- Briefs: developer manages own briefs only
CREATE POLICY "briefs_all_own" ON public.briefs
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Child tables: developer accesses via ownership of parent brief
CREATE POLICY "items_own_brief" ON public.items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "questions_own_brief" ON public.questions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "share_links_own_brief" ON public.share_links
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "replies_select_own_brief" ON public.replies
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "milestones_own_brief" ON public.milestones
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "milestone_items_own_brief" ON public.milestone_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.briefs b ON b.id = m.brief_id
      WHERE m.id = milestone_id AND b.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.briefs b ON b.id = m.brief_id
      WHERE m.id = milestone_id AND b.user_id = auth.uid()
    )
  );

CREATE POLICY "versions_select_insert_own_brief" ON public.versions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "versions_insert_own_brief" ON public.versions
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "audit_log_select_own_brief" ON public.audit_log
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

CREATE POLICY "audit_log_insert_own_brief" ON public.audit_log
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = auth.uid()));

-- Note: anon role has ZERO policies on all tables.
-- Client portal routes validate the share code server-side and use service_role strictly inside Next.js API routes.

