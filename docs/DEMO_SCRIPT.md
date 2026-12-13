# BriefReady — Final Hackathon Demonstration Script

## Official Demonstration Request

> *"I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget."*

---

## Step-by-Step Live Walkthrough

1. **Landing Page (`/`):**
   - Point out the central rule: *Never present an assumption as a fact*.
   - Click phrases inside the **Interactive Sample Fixture (Bakery Demo Request)** (`five pages`, `modern`, `ASAP`, `affordable`) to show verbatim highlighting, Three Possible Readings, and Proof Trail preview.
2. **Developer Signup & Request Creation (`/signup` → `/briefs/new`):**
   - Sign in or create a developer account.
   - Click **New Project Brief**, point out the Privacy Notice (automatic email/phone redaction + untrusted data framing).
   - Click the **"Artisan Bakery Website (Demo Scenario)"** example fixture (or paste the bakery request with a sample email like `owner@bakery.test`) and click **Analyse Request**.
3. **AI Review Workspace (`/briefs/[id]`):**
   - Show the **AI Processing Status** badge (`Deterministic Rules Engine` / `Groq Primary` / `Gemini Failover`) and `[REDACTED_EMAIL]` protection.
   - Show **Confirmed** items (`five pages`, `product catalogue`, `online enquiry form`), **Unclear** vague terms (`modern`, `ASAP`, `affordable`), and **Missing** checklist gaps (`Copywriting & photos`, `Domain & hosting`, `Revision policy`).
   - Click a card on the right to see the left panel scroll and pulse-highlight the exact source phrase; inspect the **Scope Risk Score** calculation breakdown and **Prioritized Clarification Questions**.
4. **Live Two-Browser Client Collaboration (`/c/[code]`):**
   - Click **Share Client Link** → **Generate Share Link** → open the generated `/c/[code]` link in a second independent browser window (incognito / second browser, zero account required).
   - Point out the `"Live"` or `"Live updates paused"` (5s polling fallback) badge.
   - Answer a vague-term question using **Three Possible Readings** (explicitly labelled `"Possible reading, not a fact"`) or the custom `"Other"` box.
   - Watch the developer workspace update live (or via 5s polling fallback) with the new `CLIENT` confirmed item.
5. **Two-Sided Approval & Locked Version:**
   - Client clicks **Approve Final Brief** in the client portal.
   - Developer clicks **Countersign & Lock** in the workspace → status becomes **Approved Locked**, preserving an immutable snapshot in **History & Audit**.
6. **Milestones & Scope Shield:**
   - Open **Milestones** tab, create a milestone linked strictly to Confirmed bakery requirements (`five pages`, `product catalogue`).
   - Open **Scope Shield** tab, paste a new post-approval message: *"Also please build an iOS mobile app and add a custom cake builder."*
   - Click **Compare Against Signed Brief** → Scope Shield marks additions `"Not in the confirmed brief"` against the locked signed version and drafts a neutral change-request note.
   - Click **Confirm & Propose Change Note** to persist and publish the change request without altering the signed brief.
7. **Proof Trail & Exports:**
   - Open **Editable Brief & Proof Trail** → click any brief line to verify its source tag (`QUOTE`, `CLIENT`, `USER`, `UNRESOLVED`), character offset, version, and UTC timestamp.
   - Export **PDF**, **Markdown**, and **Provenance PDF/MD** from the top bar.
