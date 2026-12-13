# BriefReady — API Contract & Shared Schemas (M0)

All endpoints accept and return JSON (except `/api/export/{id}` when `format=md|pdf`).  
All inputs and outputs are validated using **Zod**.

---

## 1. Standard Error Format

Every `4xx` / `5xx` error returns:

```json
{
  "error_code": "STALE_WRITE",
  "message": "The brief was modified by another user. Please refresh and retry.",
  "details": {
    "expected_version": 3,
    "current_version": 4
  }
}
```

Common `error_code` values:
- `UNAUTHORIZED` (401)
- `FORBIDDEN` (403)
- `NOT_FOUND` (404)
- `VALIDATION_ERROR` (400)
- `INVALID_SHARE_CODE` (403)
- `SHARE_LINK_EXPIRED` (410)
- `SHARE_LINK_REVOKED` (410)
- `STALE_WRITE` (409)
- `VERSION_LOCKED` (409)
- `RATE_LIMITED` (429)
- `INTERNAL_ERROR` (500 — never exposes stack traces or keys)

---

## 2. Core Shared Schemas

### `Item`
```ts
{
  id: string; // uuid
  brief_id: string; // uuid
  status: "Confirmed" | "Unclear" | "Missing";
  category: "deliverable" | "feature" | "constraint" | "date" | "responsibility" | "decision" | "ambiguity" | "scope_change";
  label: string;
  quote: string;
  start: number | null;
  end: number | null;
  source: "QUOTE" | "KB" | "CLIENT" | "USER";
  origin: "llm_primary" | "llm_failover" | "rules" | "human";
  hint: string;
  version: number;
  created_at: string; // ISO UTC
}
```

### `RealtimeEvent` (Broadcast Payload — No Private Content)
```ts
{
  brief_id: string;
  event_type: "brief.updated" | "item.updated" | "reply.created" | "brief.approved" | "milestone.updated" | "share.revoked" | "scope_shield.checked";
  version: number;
}
```

---

## 3. Endpoint Specifications

### `GET /api/health` (Public — Keep-Alive & Monitoring)
- **Response 200 (or 503 when DB degraded / unconfigured in production):** `{ status: "ok" | "degraded", service: "BriefReady", timestamp, database: "connected" | "degraded" | "unconfigured", ai_providers: { groq: boolean, gemini: boolean, rules_fallback: true } }`

### `GET /api/profile` & `PATCH /api/profile` (Developer)
- Fetches or updates the developer's `profiles` record (`full_name`, `company_name`).

### `POST /api/review` (Developer — Run Analysis Pipeline)
- **Request:** `{ title?: string, text: string (10..25000 chars), project_type?: "auto" | "website" | "mobile_app" | "logo" | "video" | "general", persist?: boolean }`
- **Behavior:** Redacts emails/phones, runs Extractor (with failover) → Ambiguity → Gap → **Skeptic** → Questioner → BriefWriter. Persists brief, items, questions, v1 version, and audit log if authenticated & `persist !== false`.
- **Response 201:** `{ brief_id, title, project_type, risk_score, risk_level, settled_count, total_decisions, items, questions, brief_sections, brief_text, provider_used, redactions_count, version }`

### `GET /api/briefs` & `GET /api/briefs/{id}` & `PATCH /api/briefs/{id}` & `DELETE /api/briefs/{id}` (Developer)
- Lists developer briefs with search/status filter, fetches full workspace state (`brief`, `items`, `questions`, `replies`, `milestones`, `share_links`, `versions`, `audit_log`), updates editable `brief_sections` (`USER` edit with optimistic `expected_version` check; resets approval if approved version is superseded), or permanently deletes a brief.

### `PATCH /api/items/{id}` (Developer — Edit / Confirm / Delete Item)
- **Request:** `{ label?: string, status?: "Confirmed" | "Unclear" | "Missing", hint?: string, expected_version: number }`
- **Rule:** Developer edits automatically tag `source = "USER"`, `origin = "human"`, `is_edited = true`. Increments `brief.version` & `item.version`, writes `audit_log`, broadcasts `item.updated`. If brief was `approved_locked`, creates a new superseding draft version and resets approval state.

### `POST /api/share` & `POST /api/share/{id}/revoke` (Developer)
- **`POST /api/share` Request:** `{ brief_id: uuid, label?: string, expires_in_days: number (1..90) }`
- **Response 201:** `{ share_link_id, share_url, raw_code_once, code_prefix, expires_at }` *(raw code returned only once at creation; only SHA-256 hash stored).*

### `GET /api/client/{code}` (Client — Share Code Auth)
- **Validation:** Hash `code`, verify `expires_at > now()`, `revoked_at IS NULL`.
- **Response 200:** Strictly scoped client DTO: `{ brief_id, title, status, project_type, version, approved_version, client_approved_at, developer_approved_at, brief_sections, confirmed_items, unclear_items, questions, replies, milestones }` *(never leaks internal-only notes or other briefs).*

### `POST /api/reply` (Client — Answer Clarification Question)
- **Request:** `{ code: string, question_id: uuid, answer_text: string (1..2000), selected_reading_id?: string, client_label?: string, expected_version: number }`
- **Behavior:** Validates share code & `expected_version`. Runs Client-Reply Agent + **The Skeptic** against `answer_text` (or selected reading). Checks for contradictions against existing `Confirmed` items (`"5 pages"` vs `"10 pages"`). Creates `Confirmed` item with `source = "CLIENT"`, updates `brief_sections`, appends `versions` + `audit_log`, broadcasts `reply.created`.

### `POST /api/briefs/{id}/approve` (Client or Developer)
- **Request:** `{ actor: "client" | "developer", code?: string, expected_version: number }`
- **Behavior:**
  - `client`: requires valid `code`, marks `client_approved_at`.
  - `developer`: requires authenticated owner, marks `developer_approved_at`. If `client_approved_at` is already set, transitions brief to `approved_locked`, creates immutable `versions` row with `approval_state = 'locked_approved'`.
  - Broadcasts `brief.approved`.

### `POST /api/milestones` & `PATCH /api/milestones/{id}` (Developer)
- **Request (`POST`):** `{ brief_id, title, description, due_date?, linked_item_ids: uuid[], expected_version }`
- **Validation:** `linked_item_ids` must belong to the brief and have `status === 'Confirmed'`.

### `POST /api/milestones/{id}/approve` (Client)
- **Request:** `{ code: string, expected_version: number }`
- **Behavior:** Validates share code, marks milestone `client_approved = true`, `status = 'completed'`, logs audit row, broadcasts `milestone.updated`.

### `POST /api/scope-shield` & `PATCH /api/scope-shield/{id}` (Developer — Post-Sign-Off Change Check & Lifecycle)
- **Request (`POST`):** `{ brief_id: uuid, new_request_text: string (10..15000), confirm_save?: boolean, change_request_note?: string }`
- **Behavior:** Compares `new_request_text` against the **locked signed version** (`versions` where `approval_state = 'locked_approved'`) only. Persists a full `scope_change_requests` record (`draft` or `proposed` if `confirm_save` is true) with comparison evidence, signed-version reference, and neutral change-request note. Never auto-sends or modifies the locked brief.
- **`PATCH /api/scope-shield/{id}`:** Updates status lifecycle (`draft` → `proposed` → `accepted` | `rejected`) and optional edited note, logs to `audit_log`, and broadcasts `scope_shield.checked`.

### `GET /api/briefs/{id}/versions` (Developer or Client via `?code=`)
- Returns ordered version history and computed field-level diffs between versions.

### `GET /api/briefs/{id}/audit` (Developer or Client via `?code=`)
- Returns chronological append-only audit log entries (`actor_type`, `actor_label`, `action`, `before_value`, `after_value`, `created_at`).

### `GET /api/briefs/{id}/provenance` (Developer or Client via `?code=`)
- Returns line-by-line provenance matrix mapping every statement in the brief to its exact `source`, `origin`, quote/reply, and timestamp.

### `GET /api/export/{id}?format=md|pdf|provenance` (Developer or Client via `?code=`)
- Generates downloadable Markdown (`.md`), formatted PDF (`.pdf`), or Provenance Report (`.md`/`.pdf`).

