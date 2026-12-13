-- BriefReady Migration 004 (Data API Role Grants)
-- New Supabase projects with restricted default Data API grants do not automatically
-- grant table privileges to service_role or authenticated.
-- Keep anon with zero table privileges and keep analysis_cache / rate_limits service_role-only.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Server-side admin client (service_role)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;

-- Authenticated user privileges (always enforced by RLS policies)
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.briefs,
  public.items,
  public.questions,
  public.share_links,
  public.milestones,
  public.milestone_items,
  public.scope_change_requests
  TO authenticated;
GRANT SELECT ON public.replies TO authenticated;
GRANT SELECT, INSERT ON public.versions, public.audit_log TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
