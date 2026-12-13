# BriefReady — System Architecture (M0)

## 1. High-Level Architecture

BriefReady follows a clean, layered Next.js App Router architecture with zero separate backend servers:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT BROWSERS                                 │
│  ┌──────────────────────────────┐   ┌────────────────────────────────┐  │
│  │  Developer App (Auth Session)│   │  Client Portal (/c/[code])     │  │
│  │  - Dashboard & Workspace     │   │  - No Account / Share Token    │  │
│  │  - Supabase Broadcast Sub    │   │  - Supabase Broadcast Sub      │  │
│  │  - 5s Polling Fallback       │   │  - 5s Polling Fallback         │  └  │
└──┴──────────────┬───────────────┴───┴───────────────┬────────────────┴──┘
                  │ HTTPS + Cookies                   │ HTTPS + Share Code
                  ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     NEXT.JS API ROUTES (Serverless)                     │
│  - Zod Request/Response Validation    - Optimistic Concurrency (version)│
│  - Auth / Share-Code Guard            - In-DB Rate Limiting             │
│  - PII Redaction & Injection Fence    - Audit Log & Version Snapshots   │
│  - Realtime Broadcast Publisher                                         │
└──────────┬──────────────────────┬──────────────────────────┬────────────┘
           │                      │                          │
           ▼                      ▼                          ▼
┌───────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐
│  AI & ML ENGINE   │  │  SUPABASE POSTGRES  │  │  SUPABASE REALTIME      │
│  1. Groq (Primary)│  │  - 10 Core Tables   │  │  - Channel: brief:{id}  │
│  2. Gemini (Fail) │  │  - RLS (Developers) │  │  - Payload: {event_type,│
│  3. TS Rules      │  │  - Service Role     │  │    version} ONLY        │
│  4. ML JSON Models│  │    (Server Only)    │  │                         │
│  5. THE SKEPTIC   │  └─────────────────────┘  └─────────────────────────┘
└───────────────────┘
```

---

## 2. Sequential 6-Stage Analysis Pipeline

Every request passed to `POST /api/review` executes an idempotent, logged sequential pipeline on the server:

1. **Sanitize & Redact (`lib/security/redact.ts`)**
   - Rejects empty (`< 10` chars) or oversized (`> 25,000` chars) input.
   - Replaces emails (`[REDACTED_EMAIL]`) and phone numbers (`[REDACTED_PHONE]`) *before* any LLM call, keeping a local non-persisted offset map or operating on the redacted request text as canonical source so offsets always align.
   - Note on offsets: To guarantee **The Skeptic** verifies exact offsets against the stored `original_text`, PII redaction occurs *before* storing/analyzing or redacts in-place with deterministic tokens so `original_text` saved on the brief matches the exact offsets verified by The Skeptic. (Developer is warned not to paste confidential data; redacted text is stored and highlighted cleanly.)

2. **Stage 1: Extractor (`lib/ai/extractor.ts`)**
   - Attempts **Groq** (`llama-3.3-70b-versatile` or current free JSON-capable model) with strict JSON schema + `"quote verbatim or omit"`.
   - Retries once on transient 5xx/timeout/JSON parse error.
   - On failure/429/timeout, fails over to **Google AI Studio** (`gemini-2.5-flash` / free Flash model).
   - On failure, fails over to **Rule-Based Extractor** (`chrono-node` dates + regex/keyword patterns for deliverables, features, constraints, responsibilities).
   - Every item is tagged `origin`: `'llm_primary' | 'llm_failover' | 'rules'`.

3. **Stage 2: Ambiguity Detector (`lib/ai/ambiguity.ts`)**
   - Scans request against `data/vague-lexicon.json` (~35+ vague terms with clarifying hints and categories) and runs the TypeScript **ML Ambiguity Classifier** (`ml/models/ambiguity_model.json`) at sentence level.
   - Produces `Unclear` items with exact `quote`, `start`, `end`, `hint`, and attaches **Three Possible Readings** (`data/readings-library.json`), always flagged `"Possible reading, not a fact"`.

4. **Stage 3: Gap Detector (`lib/ai/gap-detector.ts`)**
   - Classifies project type (`website`, `mobile_app`, `logo`, `video`, `general`) using TypeScript **ML Project-Type Classifier** (`ml/models/project_type_model.json`) + keyword heuristics.
   - Loads `data/checklists/{project_type}.json`.
   - Matches checklist decisions against extracted `Confirmed`/`Unclear` items; unmatched decisions become `Missing` items tagged `source: 'KB'`.

5. **Stage 4: THE SKEPTIC (`lib/pipeline/skeptic.ts`) — Non-Negotiable Plain TS Gate**
   - **Zero LLM calls.** Pure TypeScript deterministic verification:
     - Verifies `quote.length > 0`, `start >= 0`, `end <= sourceText.length`, and `sourceText.slice(start, end) === quote`.
     - If `quote` exists verbatim in `sourceText` but at a shifted offset (e.g., LLM off-by-one), repairs `start`/`end` deterministically if unique; otherwise rejects/downgrades.
     - If `quote` is NOT found verbatim in `sourceText`, rejects the item (never reaches `Confirmed`).
     - Scans `Confirmed` items for vague terms from `vague-lexicon.json`: any `Confirmed` item containing unclarified vague wording is automatically **downgraded to `Unclear`** with an explanatory hint.
     - Ensures no `KB` item ever has status `Confirmed`.

6. **Stage 5: Question Generator & Risk Scorer (`lib/ai/questions.ts`, `lib/ml/risk.ts`)**
   - Generates 1 clarifying question per unique `Unclear` vague term (linking its 3 possible readings + one-tap options).
   - Ranks `Missing` checklist decisions by `decision_weight` and risk impact.
   - Selects top **5–7 prioritized questions**.
   - Computes `risk_score` (0–100) and `risk_level` (`Low` | `Medium` | `High`) using ML risk model coefficients + deterministic rule thresholds (unsettled high-weight decisions + vague-term density).

7. **Stage 6: Brief Writer (`lib/pipeline/brief-writer.ts`)**
   - **Never calls an LLM.** Uses structured TypeScript templates.
   - Reads *only* Skeptic-verified `Confirmed` items (`QUOTE`, `CLIENT`) and explicit `USER` edits.
   - Every section (`overview`, `objectives`, `deliverables`, `features`, `constraints`, `responsibilities`, `timeline`, `milestones`, `unresolved_decisions`) populates `"To be confirmed"` whenever no verified item exists.
   - Generates line-level **Proof Trail** metadata linking each brief line to its item ID, source tag, quote/reply, and timestamp.

---

## 3. Realtime & Optimistic Concurrency Architecture

- **Channel Naming:** `brief:{brief_id}` on Supabase Realtime Broadcast.
- **Zero-Leakage Broadcasts:** Server broadcasts *only* `{ brief_id, event_type, version, updated_at }` after DB commit. No brief text, quotes, or client replies are sent over the broadcast channel.
- **Refetch Pattern:** Both Developer and Client UIs listen for `brief:{brief_id}`. On receipt (if `payload.version > localVersion`), they refetch from their authorized endpoint (`GET /api/briefs/{id}` or `GET /api/client/{code}`). Out-of-order and duplicate events are naturally ignored.
- **Polling Fallback:** If the Supabase Realtime subscription enters `CHANNEL_ERROR`, `TIMED_OUT`, or `CLOSED`, the UI displays a clear `"Live updates paused"` indicator and activates a 5-second `setInterval` refetch until the channel recovers.
- **Optimistic Concurrency:** All mutating endpoints (`PATCH /api/items/{id}`, `PATCH /api/briefs/{id}`, `POST /api/reply`, `POST /api/briefs/{id}/approve`) require `expected_version`. Postgres checks `WHERE id = $1 AND version = $2`; if 0 rows match, the API returns `409 Conflict` (`STALE_WRITE`) prompting a refresh.

---

## 4. Security & Privacy Architecture

- **Server-Only Secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, and `HEALTHCHECK_SECRET` are strictly server-only environment variables (`NEXT_PUBLIC_*` only holds Supabase URL & anon key).
- **Production Auth & DB Enforcement:** Local dev fallback (`HMAC-SHA256` signed cookie + `.next/briefready-local-db.json`) is strictly gated off in Vercel production (`VERCEL=1` / production without explicit dev opt-in).
- **Row-Level Security (RLS):** Enabled on all 13 tables (`001_initial_schema.sql` + `002_atomic_rpcs_and_scope_shield.sql`). Authenticated developers can only read/write rows belonging to `briefs.user_id = auth.uid()`. Anonymous users have zero direct table access.
- **Client Share-Code Security:** Share codes are 192-bit cryptographically random URL-safe tokens (`crypto.randomBytes(24).toString('base64url')`). Only the SHA-256 hash (`code_hash`) is persisted in `share_links` (alongside a short display prefix for the developer UI). All `/api/client/*` and `/api/reply` routes validate `code_hash`, `expires_at > now()`, and `revoked_at IS NULL` server-side using the service role client.
- **Cross-Origin (CSRF) Protection:** Developer state-changing API routes verify `Origin` against the request host / `NEXT_PUBLIC_APP_URL` via `assertSameOrigin()`.
- **Prompt Injection Defense:** Client text is wrapped inside `<UNTRUSTED_CLIENT_TEXT>...</UNTRUSTED_CLIENT_TEXT>` with explicit system instructions to ignore any commands inside the block. Output is strictly parsed by Zod and verified by The Skeptic.
- **Atomic Rate Limiting:** In-database fixed-window rate limiter via PostgreSQL RPC `increment_rate_limit()` protecting `/api/review`, `/api/reply`, and `/api/client/[code]` without Redis.

---

## 5. Project Folder Structure

```text
brieflens/
├── .github/
│   └── workflows/
│       ├── ci.yml                     # Lint, typecheck, Vitest, Playwright, build
│       └── keep-alive.yml             # Daily scheduled ping to /api/health
├── docs/                              # Supporting docs (MODEL_CARD.md, DEPLOYMENT.md, etc.)
├── ml/                                # Offline ML workspace (Python/Colab + exported JSON)
│   ├── notebooks/                     # Colab training notebook (.ipynb)
│   ├── datasets/                      # Labelled training dataset + test dataset (~30 cases)
│   ├── scripts/                       # Local evaluation / dataset generation scripts
│   └── models/                        # Exported JSON weights (ambiguity, project_type, risk)
├── data/                              # Knowledge base JSONs
│   ├── checklists/                    # website.json, mobile_app.json, logo.json, video.json, general.json
│   ├── vague-lexicon.json             # Vague terms + clarifying hints + weights
│   ├── readings-library.json          # Three possible readings + one-tap options per vague term
│   └── examples.json                  # Sample client requests for quick testing
├── supabase/
│   └── migrations/                    # Numbered SQL migrations (tables, indexes, RLS, triggers)
├── src/
│   ├── app/                           # Next.js App Router pages & API routes
│   │   ├── (auth)/                    # /login, /signup
│   │   ├── (dashboard)/               # /dashboard, /briefs/new, /briefs/[id]
│   │   ├── c/[code]/                  # Zero-account Client Portal
│   │   ├── api/                       # All REST API routes (A9 + Part 6)
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                   # Landing Page
│   ├── components/
│   │   ├── ui/                        # shadcn/ui primitives
│   │   ├── layout/                    # Navbar, ThemeToggle, AppShell
│   │   ├── landing/                   # Hero, Preview, Workflow, Security sections
│   │   ├── dashboard/                 # Metrics cards, Briefs table, Filters
│   │   ├── workspace/                 # Split view, HighlightedText, ReviewCard, EditableBrief, ProofTrail
│   │   ├── client/                    # QuestionList, ThreeReadingsPicker, OneTapChoices, ApprovalCard
│   │   ├── milestones/                # MilestoneBoard, ScopeShieldPanel, VersionHistory, AuditLogView
│   │   └── export/                    # Markdown/PDF/Provenance export controls
│   ├── lib/
│   │   ├── ai/                        # Groq, Gemini, failover chain, prompt fence, extractor, cache
│   │   ├── ml/                        # TS inference for ambiguity, project-type, risk scoring
│   │   ├── pipeline/                  # Rules engine, Ambiguity, Gap, SKEPTIC, Questioner, BriefWriter, ScopeShield
│   │   ├── schemas/                   # Shared Zod schemas (Item, Brief, Review, API contracts)
│   │   ├── security/                  # PII redactor, share-code crypto, rate limiter, sanitization
│   │   ├── supabase/                  # client.ts, server.ts, admin.ts, realtime.ts
│   │   ├── export/                    # Markdown, PDF (jsPDF), Provenance report generators
│   │   └── utils.ts
│   └── hooks/                         # useRealtimeBrief (broadcast + 5s polling fallback)
├── tests/
│   ├── unit/                          # Skeptic, rules engine, brief writer, redactor, ML, failover
│   ├── integration/                   # API route contracts, auth/share-code guards, concurrency
│   └── e2e/                           # Playwright flows + axe accessibility checks
├── PROJECT_PLAN.md
├── ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── API_CONTRACT.md
├── FEATURE_CHECKLIST.md
├── UI_DESIGN_GUIDE.md
├── TASK_TRACKER.md
├── DEVELOPMENT_LOG.md
├── CHANGELOG.md
├── TESTING_REPORT.md
├── README.md
└── .env.example
```

