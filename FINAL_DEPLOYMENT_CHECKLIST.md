# BriefReady — Final Deployment & Free-Tier Verification Checklist

## 1. Environment Variables Validation

| Variable | Required in Production | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase Auth & Realtime Broadcast client key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server-Only** | Server-side DB mutations & share-code validation |
| `NEXT_PUBLIC_APP_URL` | Yes | Public | Canonical domain for generated `/c/[code]` share URLs |
| `GEMINI_API_KEY` | Optional (Recommended) | **Server-Only** | Active LLM extractor, i18n translation, audio/PDF multimodal, and Help Chat |
| `GEMINI_MODEL` | Optional | **Server-Only** | Default: `gemini-flash-lite-latest` |
| `GROQ_API_KEY` | Optional | **Server-Only** | Optional primary LLM extractor ahead of Gemini |
| `GROQ_MODEL` | Optional | **Server-Only** | Default: `qwen/qwen3.8-27b` |
| `GMAIL_USER` | Optional | **Server-Only** | Direct Gmail SMTP sender email |
| `GMAIL_APP_PASSWORD` | Optional | **Server-Only** | Direct Gmail SMTP app password (falls back to Gmail compose / webhook if unset) |
| `HEALTHCHECK_SECRET` | Optional | **Server-Only** | Unlocks extended diagnostic fields on `/api/health` |

---

## 2. Live Deployment Status
- **Production URL:** `https://briefready-five-psi.vercel.app`
- **Public GitHub Repo:** `https://github.com/prathmeshsuradkar/TrymeHackathonBriefReady`
- **Vercel Hobby Function Cap:** All `/api/*` endpoints consolidated behind `src/app/api/[...slug]/route.ts` and `/auth/*` behind `src/app/auth/[action]/route.ts`.
- **Supabase Cloud DB:** `qaawocsaokhlrcgfrmpq` — migrations `001`–`004` applied; migrations `005` (`pgvector`) & `006` (templates/notifications) ready in `supabase/migrations/` with safe runtime fallbacks until applied in SQL Editor.

---

## 3. Verified Free-Tier Provider Limits
- **Groq API (Free):** ~30 RPM, ~1,000 RPD, ~8,000 TPM (optional; skipped immediately when unset).
- **Google AI Studio / Gemini (Free):** Project-specific RPM/TPM/RPD; emails/phones redacted before every call.
- **Supabase (Free):** 500 MB DB, 5 GB egress/mo, pauses after 7 days inactivity (mitigated by `.github/workflows/keep-alive.yml`).
- **Vercel (Hobby):** Non-commercial use, max 12 Serverless Functions per deployment.

---

## 4. Pre-Submission Verification Checklist
- [x] `npm run lint` passes with 0 errors.
- [x] `npm run typecheck` passes with 0 errors.
- [x] `npm test` (Vitest) passes — 6 files, 30/30 tests.
- [x] `npm run evaluate:pipeline` passes — 30/30 cases, 0 false `Confirmed` labels, 92 verified quotes.
- [x] `npm run build` succeeds cleanly.
- [x] Live production deployment `https://briefready-five-psi.vercel.app` serves HTTP 200 on `/`, `/features`, `/workflow`, `/security`, `/login`, `/signup`, `/reset-password`, and `/api/health` (`"database":"connected"`).
- [x] One-click **Instant Judge Demo** creates a real Supabase session and seeds demo briefs idempotently.
- [x] Public GitHub repository is up to date.
- [ ] **Optional in Supabase Dashboard:** Run `005_pgvector_semantic_matching.sql` and `006_templates_and_notifications.sql` in SQL Editor; enable Google OAuth provider under Authentication → Providers if you want Google Sign-In active.
