# BriefReady — Testing & Verification Report

**Execution Date:** 2026-12-13  
**Environment:** Windows (Node.js `v26.13.1`, npm `11.20.0`, Python `3.11` `.venv_ml`, Playwright Chromium `159.0.8154.6`)

---

## 1. Automated Command Results (All Executed After Final Code Edit)

| Command | Scope | Result | Timing / Counts |
| :--- | :--- | :--- | :--- |
| `npm run lint` | ESLint across all TS/TSX/JS files | **PASSED** | 0 errors, 0 warnings |
| `npm run typecheck` | `tsc --noEmit` strict TypeScript check | **PASSED** | 0 errors |
| `npm test` | Vitest unit & integration suites | **PASSED** | **4 files, 23/23 tests passed** (2.52s) |
| `npm run evaluate:pipeline` | 30-case synthetic edge-case evaluation | **PASSED** | **30/30 pass**, 92 quotes, 0 false `Confirmed`, 0/43 missed vague terms, 18/19 (95%) project type, 4.97 ms avg |
| `npm run build` | Next.js 15 production build | **PASSED** | 18 routes compiled cleanly |
| `npm run test:e2e` | Playwright two-browser E2E + `@axe-core/playwright` | **PASSED** | **2/2 suites passed** (50.0s), 0 WCAG 2.1 AA axe violations |

---

## 2. Detailed Coverage Breakdown

### 2.1 Unit Tests (`tests/unit/`)
- **`tests/unit/skeptic.test.ts` (8 tests):**
  - Verbatim match at exact offsets; shifted-offset repair choosing nearest occurrence on repeated phrases; hallucinated quote rejection; downgrading vague `Confirmed` items even when mixed with numbers (`"modern 5-page website"`); Unicode NFC + negation preservation (`"Café Crème Bakery — 5 pages, do not include a blog."`); preventing `KB` items from holding `Confirmed`; word-boundary vague-term detection; client reply verification (`CLIENT` confirmed vs pure vague downgrade).
- **`tests/unit/pipeline-and-failover.test.ts` (8 tests):**
  - Empty, too-short (`< 10`), and oversized (`> 25,000`) input validation; PII email/phone redaction keeping dates and currencies intact; LLM failover chain (`Primary -> Retry -> Secondary -> Rules`) under `429`, timeout (`AbortError`), and malformed JSON (`SyntaxError`); non-English request safety; prompt-injection blocking; `TD-10` invariants (all 30 lexicon terms have 3 `"Possible reading, not a fact"` options, none enter brief unselected, every brief line carries a source tag); `"To be confirmed"` fallback; **exact Python scikit-learn ↔ TypeScript inference parity** on `ml/datasets/parity_fixtures.json`.
- **`tests/unit/scope-shield-and-export.test.ts` (3 tests):**
  - Numeric (`"5-page"` vs `"10 pages"`) and budget (`"$3,500"` vs `"$1,200"`) contradiction detection; Scope Shield `"Not in the confirmed brief"` flagging against locked signed version; Markdown, Provenance Markdown (with character offsets & version), and paginated PDF (`%PDF`, `Page 1 of`, `APPROVAL & VERSION RECORD`) generation.

### 2.2 Integration Tests (`tests/integration/store-and-security.test.ts` — 4 tests)
- HMAC-SHA256 signed local dev session token verification and tamper/unsigned cookie rejection.
- Production guardrail disabling local filesystem JSON fallback when `VERCEL=1`.
- Fixed-window rate limiter enforcement (`limit = 2`, 3rd request blocked with `remaining: 0`).
- Full lifecycle on the Bakery Demo request: persistence, cross-user access denial, 192-bit share-link validation, client reply (`CLIENT`), optimistic concurrency `409 STALE_WRITE`, two-sided approval locking (`v4`), milestone creation + client approval + dashboard milestone counts, persistent Scope Shield `draft → proposed` lifecycle, post-lock edit reset preserving immutable `v4`, and share-link revocation blocking subsequent access.

### 2.3 End-to-End & Accessibility Tests (`tests/e2e/briefready.spec.ts` — 2 suites)
- **WCAG 2.1 AA Axe Scans:** Verified 0 violations on Landing (`/`), Login (`/login`), Signup (`/signup`), Developer Dashboard (`/dashboard`), and mobile Client Portal (`/c/[code]` at `375x812`).
- **Full Two-Browser Bakery Demo Journey:**
  - Developer signup → `/dashboard` → `/briefs/new` → analyses Bakery Demo request with sample email → verifies `[REDACTED_EMAIL]`, `Deterministic Rules Engine` badge, `five pages`, `product catalogue`, `online enquiry form`.
  - Inspects **Proof Trail** character offset location → checks `"Live updates paused"` indicator → generates share link.
  - Second independent browser context (mobile `375x812`, no account) opens `/c/[code]` → verifies `"Possible reading, not a fact"` → submits answer → approves brief.
  - Verifies **5-second polling fallback** automatically syncs client approval onto Developer screen (`Countersign & Lock` appears without manual reload) → developer locks `v4`.
  - Creates milestone linked to Confirmed requirement → runs Scope Shield → confirms & proposes change note → exports HTTP 200 Markdown and `%PDF` → revokes share link and confirms Client Portal immediately shows `Link Unavailable` → checks `/settings` keyboard navigation.

---

## 3. Externally Blocked / Unexecuted Live Cloud Checks
- **Live Cloud Supabase / Vercel / Groq / Gemini Verification:** Live API calls to Groq, Google AI Studio, Supabase Auth, Supabase Postgres migrations (`001` & `002`), Supabase Realtime Broadcast channel delivery across live cloud websockets, and a live Vercel public URL were **not executed locally** because production credentials (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`) are not present in this workspace. All failover paths, SQL migrations, Realtime broadcast publisher/subscriber code, and production guards are implemented and tested via unit/integration/local E2E tests.
