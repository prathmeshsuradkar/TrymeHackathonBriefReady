# Changelog

All notable changes to **BriefReady** are documented in this file.

## [1.0.0] - 2026-12-13 (Final Hackathon Release)
### Added
- Non-destructive migration `002_atomic_rpcs_and_scope_shield.sql` (`scope_change_requests`, `increment_rate_limit()` RPC, `purge_expired_briefs()`, `briefs` AI metadata).
- Genuine `scikit-learn 1.9.1` training pipeline (`ml/scripts/train_models.py`) with `StratifiedGroupKFold` non-leaking splits, TF-IDF + IDF JSON exports, and Python↔TS parity fixtures.
- Responsive `DeveloperShell` sidebar & mobile navigation drawer, accessible `ConfirmDialog`, and `/settings` Profile & Settings page (`/api/profile`).
- Persistent Scope Shield lifecycle (`draft` → `proposed` → `accepted` | `rejected`) via `PATCH /api/scope-shield/[id]` and read-only display on client portal.
- Full 30-term `data/readings-library.json` coverage and official Bakery Demo fixture in `data/examples.json`.
- Reproducible backup script `scripts/backup-supabase.mjs`, `FINAL_AUDIT.md`, `HACKATHON_SUBMISSION.md`, `AI_DISCLOSURE.md`, `SECURITY_CHECKLIST.md`, `KNOWN_LIMITATIONS.md`, and `FINAL_DEPLOYMENT_CHECKLIST.md`.

### Fixed & Hardened
- Signed local dev cookies with HMAC-SHA256 + timing-safe comparison and gated local auth/DB off in Vercel production (`503 CONFIG_ERROR`).
- Added `assertSameOrigin` CSRF checks, atomic optimistic concurrency (`WHERE id = $1 AND version = $2`), and explicit error handling across all Supabase operations.
- Fixed `broadcastBriefEvent` send acknowledgment and `useRealtimeBrief` reconnect refetch.
- Upgraded `generateBriefPdfBuffer` with page numbers, safe margins, clarification questions, and approval details.
- Fixed WCAG 2.1 AA color contrast violations flagged by `@axe-core/playwright`.

## [0.1.0] - 2026-12-10 (M0)
### Added
- Completed M0 planning and architecture documentation suite.
