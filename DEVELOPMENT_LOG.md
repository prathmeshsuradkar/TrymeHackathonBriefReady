# BriefReady — Development Log

## Milestone M0: Planning & Architecture
- Verified local toolchain and free-tier provider constraints.
- Authored core specification documents: `PROJECT_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_CONTRACT.md`, `FEATURE_CHECKLIST.md`, `UI_DESIGN_GUIDE.md`, and `TASK_TRACKER.md`.

## Milestones M1–M6: Core Build & Initial Implementation
- Scaffolded Next.js 15 App Router, TypeScript, Tailwind CSS v4, Zod schemas, Supabase clients, and Vitest/Playwright configuration.
- Implemented 6-stage pipeline (`redact.ts`, `providers.ts`, `rules-engine.ts`, `skeptic.ts`, `brief-writer.ts`, `orchestrator.ts`, `scope-shield.ts`), REST API routes, UI workspace, client portal, realtime hook, and PDF/Markdown exporters.

## 2026-12-13 — Final Hackathon Hardening, Real ML Training, UI Polish & Full Verification
- **Security & Auth Hardening:** Replaced unsigned local dev Base64 cookie with HMAC-SHA256 signed expiring token (`src/lib/auth/session.ts`, `src/app/api/auth/local/route.ts`); gated local auth & local JSON DB off in Vercel production; added `assertSameOrigin` CSRF protection (`src/lib/security/origin.ts`); added HTTP `503` readiness failure reporting in `/api/health`.
- **Database & Concurrency:** Created non-destructive `supabase/migrations/002_atomic_rpcs_and_scope_shield.sql` (`scope_change_requests` table + RLS, `briefs` AI metadata columns, atomic `increment_rate_limit()` RPC, `purge_expired_briefs()`). Added error checking on every Supabase query, rollback on partial `createBriefFromReview`, and SQL conditional `WHERE id = $1 AND version = $2` optimistic concurrency checks in `src/lib/db/brief-store.ts`.
- **Genuine scikit-learn ML Training:** Expanded `ml/datasets/labelled_sentences.csv` to 720 synthetic rows across 120 `template_group`s and trained `LogisticRegression` (ambiguity & project-type) and `Ridge` (risk scoring) using `StratifiedGroupKFold` / `GroupShuffleSplit` (`ml/scripts/train_models.py`), exported JSON weights + IDF vocabulary, updated `src/lib/ml/inference.ts`, and verified Python↔TypeScript parity (`ml/datasets/parity_fixtures.json`).
- **Knowledge Base & Rules Extraction:** Expanded `data/readings-library.json` to cover all 30 lexicon terms; added spelled-out number counts and feature phrase extraction (`five pages`, `product catalogue`, `online enquiry form`) in `src/lib/pipeline/rules-engine.ts`; added Bakery Demo fixture to `data/examples.json`.
- **Scope Shield, Realtime & Exports:** Persisted full `ChangeRequestRecord` lifecycle (`draft`, `proposed`, `accepted`, `rejected`) + `/api/scope-shield/[id]`; fixed `broadcastBriefEvent` send acknowledgment (`src/lib/supabase/realtime.ts`) and reconnect refetch (`src/hooks/useRealtimeBrief.ts`); upgraded PDF exports with page numbers, margins, clarification questions, and approval block (`src/lib/export/exporters.ts`).
- **UI/UX & Accessibility:** Updated dark design tokens to `#0B1120`/`#111827`, added `DeveloperShell` desktop sidebar + mobile drawer, added `/settings` Profile & Settings page, replaced `window.confirm` with accessible `ConfirmDialog`, added risk calculation breakdown + AI provider origin badge, fixed WCAG AA slate-500 text contrast issues detected by axe, and created reproducible backup script `scripts/backup-supabase.mjs`.
