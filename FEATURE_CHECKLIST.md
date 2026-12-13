# BriefReady — Complete Feature Checklist

Cross-referencing **Modules 1–15** from the Master Prompt and **Task IDs** (`FE-1..11`, `BE-1..13`, `AG-1..12`, `DA-1..9`, `TD-1..13`) from the Milestone Plan v2.

## Application Modules (1–15)
- [x] **M1: Landing Page** — Branding, nav, hero (`"Turn Unclear Requests Into Clear Project Briefs."`), `Create a Brief` / `Try an Example` CTAs, Bakery interactive sample preview, 6-stage workflow & Skeptic explanation, Proof Trail/Readings/Scope Shield/Milestones cards, security/privacy section, footer.
- [x] **M2: Authentication** — Supabase Auth signup/login/logout, protected routes, validation, error states, Profile & Settings (`/settings`), HMAC-signed local dev cookie gated off in production, zero-account client flow.
- [x] **M3: Developer Dashboard** — Real metrics (total projects, draft briefs, awaiting client, approved briefs, pending milestones, completed milestones, open questions), activity feed, search/filter/sort, quick create, accessible delete confirmation modal.
- [x] **M4: Create Project Request** — Paste box, char/length validation (10..25,000), 6 example requests (including Bakery Demo), clear/analyze buttons, privacy warning, email/phone redaction, untrusted-data framing.
- [x] **M5: AI Request Analysis** — 6-stage sequential pipeline: PII Redactor → Extractor (Groq → Gemini → Rules) → Ambiguity → Gap → **Skeptic** → Questioner → Brief Writer.
- [x] **M6: Review Workspace** — Split panel: highlighted original text with bidirectional click-to-scroll ↔ filterable `Confirmed`/`Unclear`/`Missing` cards, risk score calculation explanation, readiness meter, AI processing status badge, copy/edit/delete, source tags.
- [x] **M7: Editable Project Brief** — Document-style brief with `"To be confirmed"` unresolved fields, `"Edited by you"` badges (`USER`), add/edit/delete lines, clickable **Proof Trail** inspector showing source, location, version, and timestamp.
- [x] **M8: Three Possible Readings** — 3 interpretations per vague term across all 30 lexicon terms labeled `"Possible reading, not a fact"`, never entering brief until client chooses.
- [x] **M9: Client Sharing System** — 192-bit random tokens (SHA-256 hashed in DB), expiry, instant revoke, server validation, scoped DTO, answer questions, one-tap options, custom answers, no direct brief editing.
- [x] **M10: Realtime Collaboration** — `brief:{id}` Broadcast channel (type + version only) with send acknowledgment, refetch on event + reconnect, 5s polling fallback, `"Live updates paused"` notice, atomic optimistic concurrency (`409 STALE_WRITE`).
- [x] **M11: Approval System** — Two-sided approval (client approves → developer countersigns → locked version snapshot), edit creates new version & resets approval, agreement-vs-legal disclaimer.
- [x] **M12: Milestone Management** — Board with `todo`, `in_progress`, `awaiting_approval`, `completed`, linked `Confirmed` items, scope status tags (`In scope`, `Needs answer`, `Out of scope`), progress, due date, developer updates, client milestone approval.
- [x] **M13: Scope Shield** — Paste post-approval request → compare strictly against locked signed version → mark `"Not in the confirmed brief"` → persist `scope_change_requests` with `Draft → Proposed → Accepted | Rejected` lifecycle and developer confirmation gate.
- [x] **M14: Version History & Audit Log** — Version snapshots + side-by-side item diff comparison + append-only audit log with actor & before/after values.
- [x] **M15: Export** — Markdown, paginated PDF (with page numbers, questions, and approval record), and Provenance Report (MD & PDF).

## Division Task IDs (Milestone Plan v2)
- **Frontend:** `FE-1` to `FE-11` — Implemented and verified locally.
- **Backend:** `BE-1` to `BE-13` — Implemented and verified locally (live Supabase migrations `001` & `002` prepared for cloud apply).
- **AI Agents & LLM:** `AG-1` to `AG-12` — Implemented and verified locally (live Groq/Gemini API calls verified when keys configured; failover & rules verified via unit tests and 30-case evaluation).
- **Data & ML:** `DA-1` to `DA-9` — Implemented and verified locally (`DA-4` pgvector intentionally deferred as optional stretch goal).
- **Testing & Deployment:** `TD-1` to `TD-13` — Implemented and verified locally (`TD-4` public URL deployment requires external Vercel/Supabase credentials).
