# BriefReady — Deployment & Free-Tier Operations Guide

## 1. Prerequisites
- **Node.js:** `22.x` LTS (or `20+`, verified locally on `v26.13.1` and CI on `Node 22`).
- **npm:** `10+` (`11.20.0`).
- **Supabase Free Account** + **Vercel Hobby Account** (non-commercial use).

---

## 2. Supabase Setup (Free Tier)
1. Create a new project on [Supabase](https://supabase.com).
2. Open **SQL Editor** and execute the migrations in exact order:
   - `supabase/migrations/001_initial_schema.sql` (12 core/supporting tables, triggers, RLS)
   - `supabase/migrations/002_atomic_rpcs_and_scope_shield.sql` (`scope_change_requests`, `briefs` AI metadata columns, atomic `increment_rate_limit()` RPC, `purge_expired_briefs()`).
3. Verify RLS is enabled on all 13 tables (`profiles`, `briefs`, `items`, `questions`, `share_links`, `replies`, `milestones`, `milestone_items`, `versions`, `audit_log`, `scope_change_requests`, `analysis_cache`, `rate_limits`).
4. Under **Authentication → URL Configuration**, add your production Vercel URL to **Site URL** and **Redirect URLs** (`https://<your-domain>/dashboard`).
5. Copy `Project URL`, `anon public` key, and `service_role` secret key (server-only!).

---

## 3. Vercel Deployment (Hobby Tier)
1. Push the repository to GitHub (`.gitignore` excludes `.env*`, `.venv_ml/`, `backups/`).
2. Import the repository into Vercel (Root Directory: `brieflens` if monorepo, or repo root).
3. Configure all required Environment Variables in Vercel Project Settings:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
NEXT_PUBLIC_APP_URL=https://<your-deployed-domain>.vercel.app
GROQ_API_KEY=<your-groq-key>
GROQ_MODEL=llama-3.3-70b-versatile
GEMINI_API_KEY=<your-gemini-key>
GEMINI_MODEL=gemini-2.5-flash
HEALTHCHECK_SECRET=<random-32-char-secret>
```

> **Production Safety Note:** Local authentication and local filesystem JSON persistence are automatically disabled on Vercel (`VERCEL=1`). If `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` are missing in production, `/api/health` returns HTTP `503` and authenticated API routes fail safely.

4. Deploy and verify `GET https://<your-domain>/api/health` returns HTTP `200` with `"status":"ok"` and `"database":"connected"`.

---

## 4. Keep-Alive, Backups & Pre-Demo Checklist
- **GitHub Actions Keep-Alive:** Set repository secret `BRIEFLENS_APP_URL` to your deployed URL so `.github/workflows/keep-alive.yml` pings `/api/health` daily at 08:00 UTC (preventing Supabase Free 7-day inactivity pause).
- **Reproducible Database Backup:** Before each round or demo, run:
  ```bash
  node scripts/backup-supabase.mjs
  ```
  This exports all Supabase tables (or local dev store) into `./backups/briefready-backup-<timestamp>.json` (gitignored).
- **Pre-Judging Wake & Verify Checklist:**
  1. Open `https://<your-domain>/api/health` and confirm HTTP `200` and `"database":"connected"`.
  2. Export active demo briefs via `/api/export/{id}?format=md` and `/api/export/{id}?format=provenance`.
  3. Confirm Groq (`console.groq.com/settings/limits`) and Google AI Studio (`aistudio.google.com`) free-tier quotas have not hit daily caps.
