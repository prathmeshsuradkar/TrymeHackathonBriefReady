# BriefReady — Database Schema & RLS Design (M0)

Database: **Supabase PostgreSQL** (Free Tier)  
Migrations location: `supabase/migrations/`

---

## 1. Entity-Relationship Overview

```
auth.users (Supabase Auth)
   └── 1:1 ── profiles
                 └── 1:N ── briefs (version, status, project_type, risk_score, approval state)
                              ├── 1:N ── items (status, category, quote, start, end, source, origin)
                              ├── 1:N ── questions (ranked, vague_term, readings, one_tap_options)
                              ├── 1:N ── replies (question_id, answer_text, selected_reading, verified_quote)
                              ├── 1:N ── milestones (title, status, due_date, client_approved)
                              │            └── M:N ── milestone_items ── items
                              ├── 1:N ── versions (version_number, snapshot_json, is_approved, locked_at)
                              ├── 1:N ── audit_log (append-only: actor_type, actor_id, action, before, after)
                              └── 1:N ── share_links (code_hash, code_prefix, expires_at, revoked_at)
```

Supporting internal & lifecycle tables:
- `scope_change_requests` (persistent Scope Shield comparisons & lifecycle `draft | proposed | accepted | rejected`)
- `analysis_cache` (input SHA-256 hash → cached pipeline output JSON, TTL-based to protect free-tier LLM quotas)
- `rate_limits` (key + window bucket + count updated atomically via `increment_rate_limit()` PL/pgSQL RPC without Redis)

---

## 2. Table Definitions

### 2.1 `profiles`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | Matches Supabase Auth user ID |
| `email` | `text` | `NOT NULL` | Developer email |
| `full_name` | `text` | | Display name for audit logs & countersign |
| `company_name` | `text` | | Optional freelancer/studio name |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | UTC |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | UTC |

### 2.2 `briefs`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | `NOT NULL REFERENCES profiles(id) ON DELETE CASCADE` | Owner developer |
| `title` | `text` | `NOT NULL` | Auto-derived or user-edited title |
| `original_text` | `text` | `NOT NULL` | Redacted request text (canonical for offsets) |
| `project_type` | `text` | `NOT NULL CHECK (project_type IN ('website','mobile_app','logo','video','general'))` | Detected or overridden type |
| `status` | `text` | `NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','in_review','awaiting_client','client_approved','approved_locked','archived'))` | Lifecycle state |
| `risk_score` | `integer` | `NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100)` | 0–100 |
| `risk_level` | `text` | `NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low','medium','high'))` | |
| `settled_count` | `integer` | `NOT NULL DEFAULT 0` | Confirmed checklist/fact count |
| `total_decisions` | `integer` | `NOT NULL DEFAULT 0` | Total checklist decisions |
| `brief_sections` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` | Structured editable brief + proof trail pointers |
| `version` | `integer` | `NOT NULL DEFAULT 1` | Optimistic concurrency & live sync counter |
| `approved_version` | `integer` | `NULL` | Points to locked version number if approved |
| `client_approved_at` | `timestamptz` | `NULL` | Timestamp of client approval |
| `developer_approved_at` | `timestamptz` | `NULL` | Timestamp of developer countersign |
| `expires_at` | `timestamptz` | `NULL` | Optional brief retention expiry |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

*Indexes:* `(user_id, updated_at DESC)`, `(status)`.

### 2.3 `items`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `status` | `text` | `NOT NULL CHECK (status IN ('Confirmed','Unclear','Missing'))` | |
| `category` | `text` | `NOT NULL` | `deliverable`, `feature`, `constraint`, `date`, `responsibility`, `decision`, `ambiguity`, `scope_change` |
| `label` | `text` | `NOT NULL` | Concise summary / checklist title |
| `quote` | `text` | `NOT NULL DEFAULT ''` | Exact substring from `original_text` or client reply |
| `start_offset` | `integer` | `NULL CHECK (start_offset >= 0)` | Character start index in `original_text` (null for KB/CLIENT) |
| `end_offset` | `integer` | `NULL CHECK (end_offset >= start_offset)` | Character end index |
| `source` | `text` | `NOT NULL CHECK (source IN ('QUOTE','KB','CLIENT','USER'))` | Provenance source |
| `origin` | `text` | `NOT NULL CHECK (origin IN ('llm_primary','llm_failover','rules','human'))` | Generator origin |
| `hint` | `text` | `NOT NULL DEFAULT ''` | Clarification hint / downgrade reason |
| `section_key` | `text` | `NULL` | Maps into brief section (`overview`, `deliverables`, etc.) |
| `is_edited` | `boolean` | `NOT NULL DEFAULT false` | True when edited by developer (`USER`) |
| `version` | `integer` | `NOT NULL DEFAULT 1` | Row-level optimistic concurrency |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

*Constraint:* `CHECK ((status <> 'Confirmed') OR (source IN ('QUOTE','CLIENT','USER')))` — Enforces at DB level that `KB` checklist items can **never** be `Confirmed`!  
*Indexes:* `(brief_id, status)`, `(brief_id, category)`.

### 2.4 `questions`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `item_id` | `uuid` | `NULL REFERENCES items(id) ON DELETE SET NULL` | Linked `Unclear` or `Missing` item |
| `question_text` | `text` | `NOT NULL` | Plain-language clarification question |
| `vague_term` | `text` | `NULL` | Matched vague term if ambiguity question |
| `priority_rank` | `integer` | `NOT NULL DEFAULT 1` | 1 = highest priority |
| `decision_weight` | `numeric(4,2)` | `NOT NULL DEFAULT 1.0` | Weight used in ranking & risk score |
| `possible_readings` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` | Array of 3 `{ id, label, description, disclaimer: "Possible reading, not a fact" }` |
| `one_tap_options` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` | Short selectable answer chips |
| `status` | `text` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','contradiction','dismissed'))` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

*Indexes:* `(brief_id, priority_rank)`.

### 2.5 `replies`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `question_id` | `uuid` | `NOT NULL REFERENCES questions(id) ON DELETE CASCADE` | |
| `share_link_id` | `uuid` | `NULL REFERENCES share_links(id) ON DELETE SET NULL` | Which link submitted it |
| `client_label` | `text` | `NOT NULL DEFAULT 'Client'` | Optional display name provided by client |
| `answer_text` | `text` | `NOT NULL` | Raw client answer or chosen reading text |
| `selected_reading_id` | `text` | `NULL` | If selected from Three Possible Readings |
| `is_contradiction` | `boolean` | `NOT NULL DEFAULT false` | Flagged if conflicts with an earlier `Confirmed` item |
| `contradiction_note` | `text` | `NULL` | Explanation of conflict |
| `created_item_id` | `uuid` | `NULL REFERENCES items(id) ON DELETE SET NULL` | Resulting Skeptic-verified `CLIENT` item |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

### 2.6 `milestones`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `title` | `text` | `NOT NULL` | |
| `description` | `text` | `NOT NULL DEFAULT ''` | |
| `due_date` | `date` | `NULL` | |
| `status` | `text` | `NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','awaiting_approval','completed'))` | |
| `progress` | `integer` | `NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100)` | |
| `developer_update` | `text` | `NOT NULL DEFAULT ''` | Latest developer note |
| `client_approved` | `boolean` | `NOT NULL DEFAULT false` | |
| `client_approved_at` | `timestamptz` | `NULL` | |
| `version` | `integer` | `NOT NULL DEFAULT 1` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

### 2.7 `milestone_items`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `milestone_id` | `uuid` | `NOT NULL REFERENCES milestones(id) ON DELETE CASCADE` | |
| `item_id` | `uuid` | `NOT NULL REFERENCES items(id) ON DELETE CASCADE` | Linked `Confirmed` item |
| `PRIMARY KEY (milestone_id, item_id)` | | | Composite PK |

### 2.8 `versions`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `version_number` | `integer` | `NOT NULL` | Unique per brief |
| `summary` | `text` | `NOT NULL` | Human-readable change summary |
| `snapshot` | `jsonb` | `NOT NULL` | Full immutable snapshot of `brief_sections`, `items`, `questions` |
| `approval_state` | `text` | `NOT NULL DEFAULT 'draft' CHECK (approval_state IN ('draft','client_approved','locked_approved','superseded'))` | |
| `created_by_type` | `text` | `NOT NULL CHECK (created_by_type IN ('developer','client','agent','system'))` | |
| `created_by_label` | `text` | `NOT NULL` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `UNIQUE (brief_id, version_number)` | | | |

*Immutability rule:* Database trigger / server guard prevents `UPDATE` or `DELETE` on `versions` rows where `approval_state = 'locked_approved'` (except transitioning `superseded` only when a brand-new version supersedes it, or keeping locked version permanently immutable and marking the brief's active version as a higher number). Better yet: keep `locked_approved` rows 100% immutable! A new edit creates `version_number = N + 1` in `versions` and clears `briefs.approved_version` / resets `briefs.status = 'in_review'`.

### 2.9 `audit_log` (Append-Only)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `actor_type` | `text` | `NOT NULL CHECK (actor_type IN ('developer','client','agent','system'))` | |
| `actor_label` | `text` | `NOT NULL` | e.g., `Extractor (groq)`, `Skeptic`, `Developer`, `Client` |
| `action` | `text` | `NOT NULL` | e.g., `brief.created`, `item.edited`, `reply.submitted`, `brief.locked`, `scope_shield.checked` |
| `entity_type` | `text` | `NOT NULL` | `brief`, `item`, `question`, `reply`, `milestone`, `share_link`, `scope_change` |
| `entity_id` | `uuid` | `NULL` | |
| `before_value` | `jsonb` | `NULL` | |
| `after_value` | `jsonb` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

*Append-Only Trigger:* PostgreSQL trigger raises exception on `UPDATE` or `DELETE` on `audit_log` (except cascade delete when parent `brief` is explicitly deleted by developer).

### 2.10 `share_links`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `brief_id` | `uuid` | `NOT NULL REFERENCES briefs(id) ON DELETE CASCADE` | |
| `created_by` | `uuid` | `NOT NULL REFERENCES profiles(id) ON DELETE CASCADE` | |
| `code_hash` | `text` | `NOT NULL UNIQUE` | SHA-256 hex digest of raw share token |
| `code_prefix` | `text` | `NOT NULL` | First 6 chars for developer UI reference |
| `label` | `text` | `NOT NULL DEFAULT 'Client Review Link'` | |
| `expires_at` | `timestamptz` | `NOT NULL` | Mandatory expiry |
| `revoked_at` | `timestamptz` | `NULL` | Set when revoked |
| `last_accessed_at` | `timestamptz` | `NULL` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

---

## 3. Row-Level Security (RLS) Strategy

1. **RLS Enabled on ALL tables.**
2. **Developer Access Policies (`authenticated` role):**
   - `profiles`: `id = auth.uid()` (SELECT, UPDATE).
   - `briefs`: `user_id = auth.uid()` (SELECT, INSERT, UPDATE, DELETE).
   - Child tables (`items`, `questions`, `replies`, `milestones`, `milestone_items`, `versions`, `audit_log`, `share_links`): `EXISTS (SELECT 1 FROM briefs b WHERE b.id = brief_id AND b.user_id = auth.uid())`.
   - `audit_log`: INSERT allowed for owner; UPDATE and DELETE denied via RLS & trigger (cascade delete from `briefs` still works as table owner / `SECURITY DEFINER`).
3. **Anonymous / Client Access (`anon` role):**
   - Zero `SELECT/INSERT/UPDATE/DELETE` policies for `anon`.
   - All client requests go through Next.js Route Handlers (`/api/client/[code]`, `/api/reply`, `/api/briefs/[id]/approve`, `/api/milestones/[id]/approve`, `/api/export/[id]`) which validate the share token hash on the server using `SUPABASE_SERVICE_ROLE_KEY` and return strictly scoped DTOs.

