-- BriefReady Migration 006 (Custom Agency Checklists/Templates + Gmail Notification Settings & Logs)

CREATE TABLE IF NOT EXISTS public.agency_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  base_project_type text NOT NULL DEFAULT 'website'
    CHECK (base_project_type IN ('website','mobile_app','logo','video','general')),
  description text NOT NULL DEFAULT '',
  decisions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agency_templates_user
  ON public.agency_templates(user_id, updated_at DESC);

ALTER TABLE public.agency_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agency_templates_own" ON public.agency_templates;
CREATE POLICY "agency_templates_own" ON public.agency_templates
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE IF NOT EXISTS public.notification_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  gmail_enabled boolean NOT NULL DEFAULT true,
  recipient_email text NOT NULL DEFAULT '',
  notify_on_reply boolean NOT NULL DEFAULT true,
  notify_on_contradiction boolean NOT NULL DEFAULT true,
  notify_on_approval boolean NOT NULL DEFAULT true,
  webhook_url text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_settings_own" ON public.notification_settings;
CREATE POLICY "notification_settings_own" ON public.notification_settings
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  brief_id uuid NULL REFERENCES public.briefs(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  recipient_email text NOT NULL,
  subject text NOT NULL,
  body_preview text NOT NULL,
  delivery_status text NOT NULL DEFAULT 'logged_ready',
  delivery_method text NOT NULL DEFAULT 'gmail_compose',
  gmail_compose_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_user
  ON public.notification_logs(user_id, created_at DESC);

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_logs_own" ON public.notification_logs;
CREATE POLICY "notification_logs_own" ON public.notification_logs
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.agency_templates,
  public.notification_settings,
  public.notification_logs
  TO service_role, authenticated;
