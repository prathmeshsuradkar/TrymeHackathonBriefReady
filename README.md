# BriefReady — Evidence-First Project Brief Review & Client Collaboration

**BriefReady** turns unstructured, ambiguous client requests into editable, evidence-backed project briefs. Clients clarify open questions and approve final scope through an expiring share link—with zero account required—while both parties receive live updates.

> **Central Product Rule:** *Never present an assumption as a fact.* Every `Confirmed` item must originate from (1) a verbatim quote in the original client request verified at exact character offsets by **The Skeptic**, (2) a verified client reply (`CLIENT`), or (3) an explicit developer edit (`USER`).

---

## Key Features

- **6-Stage Sequential Pipeline:** PII Redactor → Extractor (Groq primary → Gemini failover → TypeScript rules fallback) → Ambiguity Detector → Checklist Gap Detector → **The Skeptic** (plain TypeScript verifier) → Ranked Questions & Template Brief Writer.
- **Review Workspace:** Split-screen original request with color-coded highlights (`Confirmed`, `Unclear`) and bidirectional click-to-scroll synchronization against filterable review cards, risk calculation breakdown, and AI provider origin indicator.
- **Editable Brief & Proof Trail:** Document-style brief where unresolved decisions always read `"To be confirmed"`. Clicking any brief line reveals its exact source (`QUOTE`, `CLIENT`, `USER`, `UNRESOLVED`), verbatim quote/reply, character offset, version, and UTC timestamp.
- **Three Possible Readings & One-Tap Answers:** Every vague term across the 30-term lexicon (`"modern"`, `"simple"`, `"ASAP"`, `"affordable"`, etc.) presents 3 tailored interpretations labeled `"Possible reading, not a fact"` alongside mobile-friendly one-tap choices.
- **Zero-Account Client Portal (`/c/[code]`):** 192-bit CSPRNG share codes stored solely as SHA-256 hashes, with expiry, instant revocation, contradiction alerts, and two-sided approval locking.
- **Realtime Broadcast + 5s Polling Fallback:** Uses Supabase Realtime broadcast channel `brief:{id}` (payload carries only `event_type` and `version`, never private text) with automatic reconnect refetch, 5-second polling fallback, and `"Live updates paused"` indicator.
- **Milestones & Persistent Scope Shield:** Track milestones linked strictly to `Confirmed` items; paste post-sign-off requests into **Scope Shield** to compare strictly against the locked signed version, flag additions `"Not in the confirmed brief"`, and manage change requests (`Draft → Proposed → Accepted | Rejected`).
- **Exports & Auditability:** Export Markdown, paginated PDF (with page numbers, questions, and approval block), and Provenance Reports (MD & PDF); inspect version diffs and the append-only audit log.
- **Profile & Settings (`/settings`):** Responsive desktop sidebar + mobile navigation drawer, light/dark/system theme persistence (`#0B1120` / `#111827` dark palette), and developer profile management.

---

## Tech Stack (100% Free-Tier Friendly)

| Layer | Technology |
| :--- | :--- |
| Frontend & UI | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `next-themes` |
| Backend & Validation | Next.js API Route Handlers, Zod |
| Database & Auth | Supabase Free (PostgreSQL, Auth, Row Level Security, Realtime Broadcast) |
| AI Providers | Groq API (Primary) → Google AI Studio Gemini (Secondary) → Deterministic TS Rules (`chrono-node`) |
| Offline ML | Python 3.11 + Pandas + scikit-learn (`LogisticRegression`, `Ridge`), exported as JSON weights + IDF executed in TypeScript |
| Testing & CI | Vitest, Playwright, `@axe-core/playwright`, GitHub Actions |

---

## Quick Start (Local Development)

### 1. Prerequisites
- Node.js `>= 20` (CI uses Node `22` LTS; verified on `v26.13.1`)
- npm `>= 10` (`11.20.0`)

### 2. Install & Configure
```bash
git clone <your-repo-url>
cd brieflens
npm ci
cp .env.example .env.local
```

> **Zero-Config Local Dev Mode:** In local development (`NODE_ENV=development`), if Supabase env vars are not set, BriefReady uses an HMAC-signed dev session cookie (`briefready_local_dev`) and local disk persistence (`.next/briefready-local-db.json`). On Vercel production (`VERCEL=1`), local auth and local JSON storage are strictly disabled and require verified Supabase credentials.

### 3. Configure Supabase & Free LLM Keys (`.env.local`)
Fill in `.env.local` using `.env.example`:
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; **never** prefix with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_APP_URL`
- `GROQ_API_KEY` & `GROQ_MODEL`
- `GEMINI_API_KEY` & `GEMINI_MODEL`
- `HEALTHCHECK_SECRET` (optional)

Apply SQL migrations in order in Supabase SQL Editor:
1. [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql)
2. [supabase/migrations/002_atomic_rpcs_and_scope_shield.sql](supabase/migrations/002_atomic_rpcs_and_scope_shield.sql)

### 4. Run Locally & Verify
```bash
npm run dev
```
Open `http://localhost:3000`.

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
