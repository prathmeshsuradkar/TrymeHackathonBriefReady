# BriefReady — Evidence-First Project Brief Review & Client Collaboration

**BriefReady** turns unstructured client requests (typed text, voice dictation, PDFs, audio notes, or multi-turn email/chat threads) into editable, evidence-verified project briefs. Clients clarify open questions in 6 languages and approve final scope through an expiring share link—with zero account required—while both parties receive live updates.

> **Central Product Rule:** *Never present an assumption as a fact.* Every `Confirmed` item must originate from (1) a verbatim quote in the original client request verified at exact character offsets by **The Skeptic**, (2) a verified client reply (`CLIENT`), or (3) an explicit developer edit (`USER`).

---

## Key Features

- **6-Stage Sequential Pipeline:** PII Redactor → Extractor (Groq primary → Gemini failover → TypeScript rules fallback) → Ambiguity Detector → Checklist Gap Detector → **The Skeptic** (plain TypeScript verifier) → Ranked Questions & Template Brief Writer.
- **Multi-Turn Email & Chat Thread Ingestion:** Separates speaker turns (Slack/WhatsApp/email), prevents developer suggestions from auto-confirming, flags intra-thread contradictions (`5-page` vs `8 pages`, budget/stack shifts), and preserves exact character offsets.
- **Voice Dictation & PDF / Audio Upload (`/briefs/new`):** Live Speech-to-Text dictation and `.pdf`, `.txt`, `.md`, `.mp3`, `.wav`, `.m4a` ingestion with automatic PII redaction before Skeptic verification.
- **Review Workspace & Proof Trail (`/briefs/[id]`):** Split-screen original request with color-coded highlights, bidirectional click-to-scroll cards, risk calculation breakdown, `"To be confirmed"` unresolved placeholders, and clickable Proof Trail (`QUOTE`, `CLIENT`, `USER`, `UNRESOLVED`, offset, version, UTC timestamp).
- **Zero-Account 6-Language Client Portal (`/c/[code]`):** 192-bit CSPRNG share codes stored as SHA-256 hashes, Three Possible Readings (`"Possible reading, not a fact"`), one-tap choices, live translation (`EN / ES / FR / DE / HI / PT`), contradiction detection, and two-sided approval locking.
- **Realtime Broadcast + 5s Polling Fallback:** Uses Supabase Realtime broadcast channel `brief:{id}` (carrying only `event_type` and `version`) with automatic reconnect refetch and optimistic concurrency (`409 STALE_WRITE`).
- **Semantic `pgvector` Scope Shield & Delivery Check:** Compares post-sign-off requests strictly against the locked signed version using 256-dim concept vectors + `pgvector` (catching paraphrased requirements like *"Stripe"* ↔ *"payment gateway"*), manages `Draft → Proposed → Accepted | Rejected` change requests directly with clients, and verifies milestone delivery notes + optional public HTTPS staging URLs before client sign-off.
- **Custom Agency Templates, Gmail Alerts & Help Chat:** Create studio checklists in `/settings`, configure Gmail notifications & alert triggers, ask the embedded **BriefReady Gemini Help** chat anywhere, or launch **Instant Judge Demo** (`POST /api/auth/demo`) in one click.
- **Public Live Pages & Exports:** `/features`, `/workflow` (live pipeline sandbox), `/security`, plus Markdown, paginated PDF, and Provenance Reports (MD & PDF).

---

## Tech Stack (100% Free-Tier Friendly)

| Layer | Technology |
| :--- | :--- |
| Frontend & UI | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `next-themes` |
| Backend & Validation | Next.js API Route Handlers, Zod |
| Database & Auth | Supabase Free (PostgreSQL + `pgvector`, Auth + Google OAuth, Row Level Security, Realtime Broadcast) |
| AI Providers | Groq API (Primary) → Google AI Studio Gemini (Secondary + Multimodal/i18n/Chat) → Deterministic TS Rules (`chrono-node`) |
| Offline ML | Python 3.11 + Pandas + scikit-learn (`LogisticRegression`, `Ridge`), exported as JSON weights + IDF executed in TypeScript |
| Testing & CI | Vitest, Playwright, `@axe-core/playwright`, GitHub Actions |

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js `>= 20` (CI uses Node `22` LTS; verified on `v26.15.0`)
- npm `>= 10` (`11.x`)

### 2. Clone, Install & Configure
```bash
git clone https://github.com/prathmeshsuradkar/TrymeHackathonBriefReady.git
cd TrymeHackathonBriefReady
npm ci
cp .env.example .env.local
```
*(Note: On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution policy blocks `npm.ps1`.)*

> **Zero-Config Local Dev Mode:** In local development (`NODE_ENV=development`), if Supabase env vars are not set, BriefReady uses an HMAC-signed dev session cookie (`briefready_local_dev`) and local disk persistence (`.next/briefready-local-db.json`). On Vercel production (`VERCEL=1`), local auth and local JSON storage are strictly disabled and require verified Supabase credentials.

### 3. Configure Supabase & Free LLM Keys (`.env.local`)
Fill in `.env.local` using `.env.example`:
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; **never** prefix with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_APP_URL` (`http://localhost:3000` locally, or your deployed URL)
- `GEMINI_API_KEY` & `GEMINI_MODEL` (`gemini-flash-lite-latest`)
- `GROQ_API_KEY` & `GROQ_MODEL` (optional primary extractor)
- `GMAIL_USER` & `GMAIL_APP_PASSWORD` (optional for direct SMTP delivery; otherwise alerts generate one-click Gmail compose links or use a Google Apps Script webhook)
- `HEALTHCHECK_SECRET` (optional)

Apply SQL migrations in exact order in Supabase SQL Editor:
1. [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql)
2. [supabase/migrations/002_atomic_rpcs_and_scope_shield.sql](supabase/migrations/002_atomic_rpcs_and_scope_shield.sql)
3. [supabase/migrations/003_security_and_rls_hardening.sql](supabase/migrations/003_security_and_rls_hardening.sql)
4. [supabase/migrations/004_data_api_role_grants.sql](supabase/migrations/004_data_api_role_grants.sql)
5. [supabase/migrations/005_pgvector_semantic_matching.sql](supabase/migrations/005_pgvector_semantic_matching.sql)
6. [supabase/migrations/006_templates_and_notifications.sql](supabase/migrations/006_templates_and_notifications.sql)

### 4. Run Locally & Verify
```bash
npm run dev
```
Open `http://localhost:3000` (click **Instant Judge Demo** or sign up via `/signup`).

### 5. Run All Tests & Evaluation
```bash
npm run lint
npm run typecheck
npm test
npm run evaluate:pipeline
npm run build
npx playwright install chromium
npm run test:e2e
```

---

## Documentation Index
- [FINAL_AUDIT.md](FINAL_AUDIT.md) — Complete M0–M6 & Task-ID audit matrix
- [HACKATHON_SUBMISSION.md](HACKATHON_SUBMISSION.md) — Executive submission summary
- [AI_DISCLOSURE.md](AI_DISCLOSURE.md) — AI tools, models, datasets & templates disclosure
- [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md) — Security controls & verification
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) — Known constraints & roadmap
- [FINAL_DEPLOYMENT_CHECKLIST.md](FINAL_DEPLOYMENT_CHECKLIST.md) — Env validation & verified free-tier limits
- [PROJECT_PLAN.md](PROJECT_PLAN.md) | [ARCHITECTURE.md](ARCHITECTURE.md) | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | [API_CONTRACT.md](API_CONTRACT.md)
- [FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md) | [UI_DESIGN_GUIDE.md](UI_DESIGN_GUIDE.md) | [TESTING_REPORT.md](TESTING_REPORT.md) | [ml/MODEL_CARD.md](ml/MODEL_CARD.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
