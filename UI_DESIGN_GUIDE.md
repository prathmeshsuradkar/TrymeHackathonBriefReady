# BriefReady — UI Design Guide & Wireframes (M0)

## 1. Visual Identity & Aesthetic Direction

- **Inspiration:** Linear's crisp density and keyboard speed, Notion's clean document readability, Stripe/Vercel's restraint and precision—with an original **BriefReady** identity centered on **trust, provenance, and evidence**.
- **Modes:** Full Light Mode and Dark Mode (`next-themes` / CSS variables), high-contrast WCAG AA compliant.
- **Typography:**
  - UI & Headings: `Inter` (clean, tight tracking `-0.02em` on display headings)
  - Code / Offsets / Provenance IDs: `JetBrains Mono`
- **Color Tokens:**
  - **Light Background:** `#F8FAFC` (page), `#FFFFFF` (elevated card), `#F1F5F9` (subtle surface)
  - **Dark Background:** `#0B1120` (page), `#111827` (elevated card), `#1E293B` (subtle surface)
  - **Primary Text:** Deep Charcoal / Navy `#0F172A` (light) / `#F8FAFC` (dark)
  - **Primary Accent:** Electric Indigo `#4F46E5` (light) / `#6366F1` (dark)
  - **Semantic Status Colors (Always paired with text label + icon):**
    - `Confirmed`: Emerald Green (`#22C55E` / `#16A34A`)
    - `Unclear`: Amber (`#F59E0B` / `#D97706`)
    - `Missing` / `Risk`: Crimson / Muted Coral (`#EF4444` / `#DC2626`)
    - `Possible Reading`: Slate Violet (`#6D28D9` text / `#F5F3FF` bg + mandatory `"Possible reading, not a fact"` pill)
    - `USER` Edited: Indigo Badge (`"Edited by you"`)

---

## 2. Core Component System

- **Buttons:** Primary (Indigo), Secondary (Subtle border), Ghost, Destructive (Confirm modal). Minimum `44x44px` touch target on mobile.
- **Status & Source Badges:** Every item displays *both* its verification status (`Confirmed` | `Unclear` | `Missing`) and its source chip (`QUOTE` | `CLIENT` | `USER` | `KB`).
- **Cards & Borders:** `1px` crisp hairline borders (`border-slate-200 dark:border-slate-800`), `rounded-xl`, subtle shadow on interactive focus only.
- **Loading & Empty States:** Shimmer skeletons matching exact card dimensions; actionable empty states (e.g., `"No milestones yet — create one from a Confirmed requirement"`).

---

## 3. Wireframe Blueprints

### A. Landing Page (`/`)
```
+----------------------------------------------------------------------+
| [BriefReady Logo]      How it works   Security   [Log in] [Get Started]|
+----------------------------------------------------------------------+
|  [Evidence-First Project Scoping]                                    |
|  "Turn Unclear Requests Into Clear Project Briefs."                  |
|  Short subtitle: Stop guessing what "modern & ASAP" mean...          |
|  [ Get Started -> ]   [ See How It Works ]                           |
|                                                                      |
|  +------------------------- Interactive Preview -------------------+ |
|  | Original Request (Highlighted)  |  Confirmed / Unclear / Missing  | |
|  +---------------------------------+-------------------------------+ |
|  [3-Step Workflow: Paste & Verify -> Client Clarifies -> Lock Scope] |
|  [Developer vs Client Benefits]   [Privacy & The Skeptic Guarantee]  |
+----------------------------------------------------------------------+
```

### B. Developer Dashboard (`/dashboard`)
```
+----------------------------------------------------------------------+
| Sidebar / Topbar: BriefReady | Dashboard | [+ New Brief] | Theme/User|
+----------------------------------------------------------------------+
| [Total Briefs] [Active] [Pending Client] [Approved] [Open Questions] |
+----------------------------------------------------------------------+
| Search [_____________]  Filter: [All Status v]  Sort: [Updated v]    |
+----------------------------------------------------------------------+
| Brief Title         | Type    | Risk | Settled | Status     | Actions|
| Acme Marketing Site | Website |  64  | 4 / 10  | Awaiting   | Open   |
+----------------------------------------------------------------------+
```

### C. Review Workspace (`/briefs/[id]`)
```
+----------------------------------------------------------------------+
| <- Dashboard | Acme Site v3 | [Live: Connected] | [Share] [Export v] |
| Tabs: [Review] [Editable Brief & Proof Trail] [Milestones]           |
|       [Scope Shield] [History & Audit]                               |
+----------------------------------+-----------------------------------+
| LEFT PANEL: Original Request     | RIGHT PANEL: Analysis & Actions   |
| [Search phrases...]              | Risk: 64/100 (Med) | Settled: 4/10|
|                                  | Filter: [All][Conf][Unclear][Miss]|
| "I need a [modern] website with  |                                   |
|  [5 pages] and [contact form]    | [Confirmed | QUOTE] 5 pages       |
|  ready [ASAP]."                  | [Unclear   | QUOTE] "modern"      |
|                                  | [Missing   | KB   ] Hosting owner |
| (Click card -> highlights &      | --------------------------------- |
|  scrolls phrase into view!)      | Top Clarification Questions (5)   |
+----------------------------------+-----------------------------------+
```

### D. Zero-Account Client Portal (`/c/[code]`)
```
+----------------------------------------------------------------------+
| BriefReady Client Review | Acme Marketing Site | [Live] [Approve]    |
| Note: Agreement record only — not a legal contract.                  |
+----------------------------------------------------------------------+
| 1. Clarify Open Questions (4 remaining)                              |
|   Q1: What does "modern" mean for your visual style?                 |
|   [!] Possible reading, not a fact:                                  |
|   ( ) Minimalist & clean  ( ) Bold motion  ( ) Corporate editorial   |
|   ( ) Other: [___________________________]  [Submit Answer]          |
+----------------------------------------------------------------------+
| 2. Current Brief Summary (Read-Only) | 3. Milestones & Approvals     |
+----------------------------------------------------------------------+
```

