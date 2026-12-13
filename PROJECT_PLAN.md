# BriefReady — Project Plan & Architecture Roadmap (M0)

> **Product Name:** BriefReady  
> **Category:** AI-Powered Project Brief Review & Client Collaboration Platform  
> **Central Product Rule:** *Never present an assumption as a fact.* Every confirmed item must originate from (1) a verbatim quote from the original client request verified at exact character offsets, (2) an actual client reply, or (3) an explicit developer edit tagged `USER`.

---

## 1. Problem Statement & Evidence

Clients routinely initiate software and creative engagements with incomplete, vague, and unstructured messages—for example:

> *"I need a modern website for my business. It should be simple, attractive and ready as soon as possible."*

From such a request, a developer or small agency cannot reliably determine:
- What visual/functional standard "modern" or "attractive" means.
- Page count, content ownership, or required integrations.
- Target launch date vs. "as soon as possible".
- Budget constraints, hosting/domain ownership, or ongoing maintenance expectations.
- Which requirements are genuinely agreed upon vs. assumed.

Without a structured, evidence-backed clarification step, teams suffer scope creep, unpaid rework, missed deadlines, and client disputes.

---

## 2. Users, Roles & Access Model

| Role | Authentication | Capabilities | Restrictions |
| :--- | :--- | :--- | :--- |
| **Developer** (Freelancer / Small Team) | Supabase Auth (Email/Password) | Create briefs, paste requests, run AI/rule pipeline, edit items & brief (`USER`), create/revoke expiring share links, manage milestones, run Scope Shield, countersign briefs, export reports, delete briefs | Row-Level Security (RLS) restricts access strictly to own briefs (`user_id = auth.uid()`). Cannot forge `QUOTE` or `CLIENT` provenance tags. |
| **Client** | None (Zero-account token link via `/c/[code]`) | View authorized brief sections, answer clarification questions, select from "Three Possible Readings" or one-tap options, submit custom answers, approve brief, approve milestones | Cannot read Supabase directly. Talks only to server API routes validating hashed share code + expiry + revocation. Cannot edit developer brief text directly. |

---

## 3. Solution Overview & Named Improvements

BriefReady converts an unstructured client message into an editable, provenance-tracked project brief through a 6-stage deterministic-guarded pipeline:
1. **Extractor** (Groq primary → Google AI Studio failover → TypeScript rules fallback)
2. **Ambiguity Detector** (vague-term lexicon + ML ambiguity classifier)
3. **Gap Detector** (JSON checklist lookup by project type: Website, Mobile App, Logo, Video, General)
4. **The Skeptic** (Pure TypeScript verification: exact substring + offset validation, downgrades vague `Confirmed` items, rejects hallucinated quotes)
5. **Question Generator** (5–7 prioritized questions weighted by decision impact & project risk + 1 question per vague term)
6. **Brief Writer** (Template-based assembly using *only* verified `Confirmed` and `USER`-edited items; all unresolved decisions render as `"To be confirmed"`)

### Named Improvements (Beyond Base Product)
1. **Proof Trail & Provenance Report** *(M2 basic, M6 full report)*: Every line in the brief is clickable and reveals its exact source (`QUOTE`, `CLIENT`, `USER`), original text/reply, and UTC timestamp. Exportable as a dedicated provenance report.
2. **Three Possible Readings** *(M3 engine, M4 client tap)*: Every vague term presents 3 concrete interpretations explicitly labeled `"Possible reading, not a fact"`. They never enter the brief until the client taps one (creating a `CLIENT` reply) or answers manually.
3. **Scope Shield** *(M5)*: When a client sends a new request after brief sign-off, the developer pastes it into Scope Shield, which compares it against the **locked signed version** only, marks additions `"Not in the confirmed brief"`, and drafts a neutral change-request note requiring explicit developer confirmation before sharing.
4. **One-Tap Answers** *(M4 add-on)*: Mobile-friendly suggested choices + `"Other"` free-text box so clients can clarify scope from a phone in seconds.

---

## 4. Free-Tier Stack & Checked Operational Limits

All core infrastructure uses free tiers with zero paid dependencies (no LangGraph, ONNX, ChromaDB, Upstash, or Sentry in core):

| Service | Tier | Checked Free-Tier Limits & Constraints (Re-verified 2026-12-13) | Mitigation in BriefReady |
| :--- | :--- | :--- | :--- |
| **Groq API** (Primary LLM) | Free Tier | Organization-level per-model limits (~30 RPM, ~1,000 RPD, ~8,000 TPM, ~200,000 TPD on core free models; TPM counts input + output tokens). | Compact prompts, SHA-256 input response cache, 12s timeout, 1 retry on transient error, automatic failover to Gemini. |
| **Google AI Studio** (Secondary LLM) | Free Tier | Project-specific RPM/TPM/RPD caps on Flash-class models (resets midnight PT); free-tier prompts may be reviewed/used by Google to improve models. | Mandatory PII redaction (emails/phones) before every LLM call + prominent privacy notice warning users not to paste confidential data. |
| **Rule Engine** (Final Fallback) | Local TS | Unlimited, zero latency, deterministic (`chrono-node` + regex + lexicon + checklist). | Always available offline/under rate limits; preserves full Skeptic compliance. |
| **Supabase** (Postgres, Auth, Realtime) | Free Tier | Max 2 active projects, 500 MB DB, 50,000 MAUs, 5 GB uncached egress/mo, 1 GB storage, 200 concurrent Realtime connections, 2M Realtime messages/mo, **no automated backups**, **pauses after 7 days of inactivity**. | Daily GitHub Actions keep-alive ping to `/api/health`; reproducible `scripts/backup-supabase.mjs` export; 5-second HTTP polling fallback if Realtime drops. |
| **Vercel** (Hosting) | Hobby Plan | Non-commercial use only; 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1M function/edge invocations, 4 CPU-hrs/mo, 360 GB-hrs provisioned memory. | Keep API routes lightweight; zero Python/ONNX server; document Hobby non-commercial scope clearly. |
| **ML Pipeline** | Offline Python | Trained offline in Google Colab (Pandas + scikit-learn); exported as JSON weights/coefficients and executed purely in TypeScript. | Zero Python runtime in production; graceful degradation if model JSON is absent. |

---

## 5. User Journeys

### Journey A: Developer Creates & Reviews a Brief
1. Developer signs up / logs in via Supabase Auth (`/login`, `/signup`).
2. Opens `/dashboard` showing real metrics (total briefs, active, pending client, approved, open questions) and clicks **New Brief** (`/briefs/new`).
3. Reads privacy banner, pastes raw client message (or loads an example), clicks **Analyse Request**.
4. Server redacts emails/phones, classifies project type, runs the 6-stage pipeline with Skeptic verification, persists `brief`, `items`, `questions`, `versions (v1 draft)`, and `audit_log`.
5. Developer enters the **Review Workspace** (`/briefs/[id]`):
   - Left panel: original client text with color-coded highlights (`Confirmed`, `Unclear`) and click-to-scroll synchronization.
   - Right panel: filterable cards (`Confirmed`, `Unclear`, `Missing`), ranked clarification questions, risk score gauge, readiness meter.
   - Document tab: editable brief with `"To be confirmed"` placeholders, `"Edited by you"` badges (`USER`), and clickable **Proof Trail** inspector.
6. Developer generates an expiring client share link (`/api/share`).

### Journey B: Client Clarifies & Two-Sided Approval (No Account)
1. Client opens `/c/[code]` on desktop or mobile. Server validates SHA-256 hash of `code`, expiry, and `revoked_at`.
2. Client views authorized brief summary (never internal developer-only notes), milestones, and prioritized questions.
3. For vague terms, client sees **Three Possible Readings** labeled `"Possible reading, not a fact"` and one-tap options + `"Other"` input.
4. Client submits answers → server runs reply extractor + Skeptic → promotes verified quotes to `Confirmed` (`CLIENT`), detects contradictions (e.g., "5 pages" vs "10 pages"), increments version, appends `audit_log`, broadcasts `brief:{id}` event.
5. Developer and client both see live updates (or 5s polling fallback if disconnected).
6. Client clicks **Approve Brief** → Developer clicks **Countersign & Lock** → System saves immutable locked approved snapshot.

### Journey C: Post-Approval Milestones & Scope Shield
1. Developer creates milestones linked to `Confirmed` items (`To do` → `In progress` → `Awaiting approval` → `Completed`). Client approves milestones via `/c/[code]`.
2. Client emails/messages a new request post-approval. Developer pastes it into **Scope Shield**.
3. Server compares against the **locked signed version**, flags new/changed items `"Not in the confirmed brief"`, and drafts a neutral change-request note for developer review.
4. Developer exports final brief as **Markdown**, **PDF**, or **Provenance Report**.

---

## 6. Milestone Roadmap (M0 – M6)

| Milestone | Scope | Exit Gate |
| :--- | :--- | :--- |
| **M0: Plan & Architecture** | Understand spec, check free-tier limits, write 6 planning/architecture docs + tracker | All 6 M0 docs complete & reviewed |
| **M1: Foundation** | Next.js + TS + Tailwind + shadcn/ui, Supabase clients, Zod contracts, Skeptic module, sample fixtures, Vitest setup, `/api/health` | App boots, `/api/health` passes, Skeptic unit tests pass |
| **M2: Core MVP** | Landing page, Supabase Auth, Dashboard, Request Input (redaction + validation), Rule-based 6-stage pipeline, Review Workspace, Editable Brief + Proof Trail | End-to-end paste → analyse → review → edit → copy works cleanly |
| **M3: AI Layer & ML** | Groq primary + Gemini failover + rules fallback, prompt-injection defense, response cache, ML JSON classifiers (ambiguity, project type, risk), Three Readings | LLM failover tests pass; ML inference runs in TS; model card documented |
| **M4: Live Client Collaboration** | Supabase SQL migrations + RLS, Share link create/revoke/expiry, `/c/[code]` portal, Reply agent + contradiction detection, Realtime Broadcast + 5s polling, Two-sided approval & locking | Verified live sync across 2 separate browser contexts + polling fallback |
| **M5: Project Management** | Milestone board + client approval, Scope Shield + change-request notes, Version history & diff viewer, Append-only Audit Log | Locked version immutability, Scope Shield, and version diffs tested |
| **M6: Finish & Polish** | Markdown, PDF, & Provenance exports, Playwright E2E + axe accessibility tests, ~30 test dataset evaluation, GitHub Actions CI + keep-alive, README & deployment guide | Full test suite green, production build passes, docs complete |

---

## 7. Risks & Mitigations Summary

- **LLM Hallucination / Unverified Facts:** Mitigated by **The Skeptic** (plain TypeScript exact substring + offset check) and template-based **Brief Writer** that forbids LLM text generation for facts.
- **Prompt Injection in Pasted Requests:** Mitigated by strict XML/delimiter data-fencing (`<CLIENT_REQUEST_DATA>`), system prompt hardening, Zod output schema enforcement, and Skeptic verification.
- **Client Access Without Auth vs. RLS:** Mitigated by denying all `anon` direct table reads via RLS and routing all client reads/writes through server Next.js API routes that validate SHA-256 hashed share codes.
- **Concurrent / Out-of-Order Edits:** Mitigated by optimistic concurrency (`version` integer check on writes, HTTP `409 Conflict` on stale write) and full refetch on Realtime broadcast events.
- **Free-Tier Sleep / Rate Limits:** Mitigated by daily keep-alive cron, response caching, small prompts, provider failover, and deterministic rule fallback.

