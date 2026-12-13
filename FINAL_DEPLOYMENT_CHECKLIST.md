# BriefReady — Final Deployment & Free-Tier Verification Checklist

## 1. Environment Variables Validation

| Variable | Required in Production | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public | Supabase Auth & Realtime Broadcast client key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Server-Only** | Server-side DB mutations & share-code validation |
| `NEXT_PUBLIC_APP_URL` | Yes | Public | Canonical domain for generated `/c/[code]` share URLs |
| `GROQ_API_KEY` | Optional (Recommended) | **Server-Only** | Primary LLM extractor (falls back to Gemini/Rules if unset) |
| `GROQ_MODEL` | Optional | **Server-Only** | Default: `llama-3.3-70b-versatile` |
| `GEMINI_API_KEY` | Optional (Recommended) | **Server-Only** | Secondary failover LLM extractor |
| `GEMINI_MODEL` | Optional | **Server-Only** | Default: `gemini-2.5-flash` |
| `HEALTHCHECK_SECRET` | Optional | **Server-Only** | Unlocks extended diagnostic fields on `/api/health` |

---

## 2. Verified Free-Tier Provider Limits (`TD-13` — Checked 2026-12-13)

| Provider | Tier | Verified Official Limits | Project Safeguards |
| :--- | :--- | :--- | :--- |
| **Groq API** | Free Tier | ~30 RPM, ~1,000 RPD, ~8,000 TPM, ~200,000 TPD per model/org (subject to console updates; TPM counts input+output). | Compact prompts, SHA-256 cache, 12s timeout, 1 retry, Gemini failover, TS rules fallback. |
| **Google AI Studio (Gemini)** | Free Tier | Project-specific RPM/TPM/RPD caps resetting midnight PT; free-tier inputs may be used by Google to improve products. | Automatic email/phone redaction before calls; privacy warning on `/briefs/new`; rules fallback on 429. |
| **Supabase** | Free Tier | 2 active projects, 500 MB Postgres DB, 5 GB uncached egress/mo, 50,000 MAU, 200 concurrent Realtime connections, 2M Realtime messages/mo, **pauses after 7 days inactivity**, **no automated backups**. | Daily `.github/workflows/keep-alive.yml` ping to `/api/health`; 5s polling fallback; `scripts/backup-supabase.mjs`. |
| **Vercel** | Hobby Plan | Non-commercial use only; 100 GB Fast Data Transfer, 1M edge/function invocations, 4 CPU-hrs/mo, 360 GB-hrs provisioned memory. | Zero Python server, zero ONNX, lean serverless routes, static marketing assets. |

---

## 3. Pre-Production Gate Checklist
- [x] `supabase/migrations/001_initial_schema.sql` & `002_atomic_rpcs_and_scope_shield.sql` reviewed and non-destructive.
- [x] Unsigned local auth & filesystem JSON DB disabled automatically in Vercel production.
- [x] `npm run lint` passes with 0 errors and 0 warnings.
- [x] `npm run typecheck` passes cleanly.
- [x] `npm test` (Vitest unit + integration) passes.
- [x] `npm run evaluate:pipeline` passes 30/30 test cases with 0 false `Confirmed` labels.
- [x] `npm run build` succeeds cleanly.
- [ ] **External:** Configure live Supabase project, apply SQL migrations `001` and `002`, set Vercel env vars, deploy, and set `BRIEFLENS_APP_URL` GitHub Actions secret.
