-- BriefReady Migration 003 (Non-Destructive Security & Performance Hardening)
-- Resolves Supabase linter warnings:
--   1. Fix mutable search_path on trigger functions
--   2. Revoke PUBLIC/anon/authenticated EXECUTE on SECURITY DEFINER functions in public
--   3. Optimize RLS policies with (select auth.uid()) to avoid per-row initplan re-evaluation
--   4. Add covering indexes for foreign keys

-- 1. Fix mutable search_path on trigger functions
CREATE OR REPLACE FUNCTION public.protect_locked_versions()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF OLD.approval_state = 'locked_approved' THEN
    RAISE EXCEPTION 'Locked approved version % cannot be modified or deleted', OLD.version_number;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'audit_log is append-only and cannot be updated';
  END IF;
  RETURN OLD;
END;
$$;

-- 2. Restrict SECURITY DEFINER functions from anon/authenticated REST RPC access
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_rate_limit(text, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.purge_expired_briefs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_briefs() TO service_role;

-- 3. Optimize RLS policies with (select auth.uid())
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (select auth.uid()));

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS "briefs_all_own" ON public.briefs;
CREATE POLICY "briefs_all_own" ON public.briefs
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "items_own_brief" ON public.items;
CREATE POLICY "items_own_brief" ON public.items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "questions_own_brief" ON public.questions;
CREATE POLICY "questions_own_brief" ON public.questions
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "share_links_own_brief" ON public.share_links;
CREATE POLICY "share_links_own_brief" ON public.share_links
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "replies_select_own_brief" ON public.replies;
CREATE POLICY "replies_select_own_brief" ON public.replies
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "milestones_own_brief" ON public.milestones;
CREATE POLICY "milestones_own_brief" ON public.milestones
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "milestone_items_own_brief" ON public.milestone_items;
CREATE POLICY "milestone_items_own_brief" ON public.milestone_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.briefs b ON b.id = m.brief_id
      WHERE m.id = milestone_id AND b.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.milestones m
      JOIN public.briefs b ON b.id = m.brief_id
      WHERE m.id = milestone_id AND b.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "versions_select_insert_own_brief" ON public.versions;
CREATE POLICY "versions_select_insert_own_brief" ON public.versions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "versions_insert_own_brief" ON public.versions;
CREATE POLICY "versions_insert_own_brief" ON public.versions
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "audit_log_select_own_brief" ON public.audit_log;
CREATE POLICY "audit_log_select_own_brief" ON public.audit_log
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "audit_log_insert_own_brief" ON public.audit_log;
CREATE POLICY "audit_log_insert_own_brief" ON public.audit_log
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

DROP POLICY IF EXISTS "scope_change_requests_own_brief" ON public.scope_change_requests;
CREATE POLICY "scope_change_requests_own_brief" ON public.scope_change_requests
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.briefs b WHERE b.id = brief_id AND b.user_id = (select auth.uid())));

-- 4. Covering indexes for foreign keys
CREATE INDEX IF NOT EXISTS idx_milestone_items_item_id ON public.milestone_items(item_id);
CREATE INDEX IF NOT EXISTS idx_questions_item_id ON public.questions(item_id);
CREATE INDEX IF NOT EXISTS idx_replies_created_item_id ON public.replies(created_item_id);
CREATE INDEX IF NOT EXISTS idx_replies_question_id ON public.replies(question_id);
CREATE INDEX IF NOT EXISTS idx_replies_share_link_id ON public.replies(share_link_id);
CREATE INDEX IF NOT EXISTS idx_share_links_created_by ON public.share_links(created_by);
