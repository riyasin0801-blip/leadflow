# Lead Flow CRM — Final Build Specification (v2.1)
> **Purpose:** This is the complete, build-ready spec for Lead Flow, intended to be pasted directly into Base44 to guide development. It consolidates all prior SSOT versions and the existing Base44 build audit into one document — nothing dropped, nothing invented.

---

## 1. Project Identity

**Product Name:** Lead Flow
**Platform:** Base44 (React + Vite + Tailwind + Base44 BaaS)
**Core Mission:** A high-intensity "System of Action" CRM that forces sales accountability through automated urgency, forced lead movement, and layered data security.
**Target Market:** Scalable enterprises (50–500+ users), multi-tenant, multi-vertical (education, healthcare, real estate, etc. via industry masking).

---

## 2. Technical Infrastructure

- **Data layer:** Base44's built-in database, with Row-Level Security enforced at the **application layer** (Base44 does not expose raw Postgres-level RLS — build all tenant/role isolation checks explicitly in every query and page load, not just at the UI level).
- **Real-time layer:** Use Base44's real-time subscriptions for leaderboard/activity updates. *(Note: a dedicated Redis cache was specified in earlier drafts — not available on Base44. Real-time subscriptions are the Base44-native equivalent and should be used everywhere the spec calls for "instant" updates.)*
- **PII Vault:** Contact fields (phone/email) must be stored so they are excluded from list-view queries by default and only fetched on explicit Detail View open, with every fetch logged to the audit trail.
- **Multi-Currency Engine:**
  - Support ₹ (INR), $ (USD), £ (GBP), € (EUR), AED, AUD, CAD.
  - Automated daily FX normalization for consolidated global reporting.
  - Regional number formatting: Lakh/Crore for India, Million/Billion elsewhere — auto-toggled by tenant region setting.

---

## 3. Entity Data Model

| Entity | Purpose |
|---|---|
| `Lead` | Core CRM record — pipeline, status, ownership, masking, tenant isolation |
| `Tenant` | Multi-tenant workspace registry — company, admin, status, currency/region |
| `Team` | Department config — shuffle days, leader, activation flag |
| `CallLog` | Call records — outcome, duration, rating, follow-up, **recording URL, AI summary** |
| `VisitLog` | GPS geo-fenced field visit check-ins — 500m perimeter validation |
| `AttendanceLog` | **New** — Geo-fenced punch-in/punch-out, separate from field visits |
| `NexusLog` | Unstructured counselor/rep interaction notes — RAG-indexed |
| `RagConversation` | AI assistant session history |
| `MessageTemplate` | Outreach templates by industry, channel, pipeline stage |
| `VerticalKnowledge` | **Renamed from `UniversityKnowledge`** — generic industry knowledge silo so the Industry Masking toggle actually works across verticals, not just education |
| `HuntedLead` | AI-prospected leads — scored, sourced, assignable |
| `DeadPool` | **New** — expired leads (Day 30+), invisible to sales floor, visible only to Admin Head/Business Head |
| `UserProfile` | **New** — 360° HR data: DOB, DOJ, anniversary, leave balances, resignation status |
| `AuditEntry` | Immutable log — every status change, call, transfer, unmask event, claim approval |

---

## 4. The Lead Lifecycle — "16/30 Protocol" (build in full — this is the core mechanic)

| Stage | Timeline | Logic |
|---|---|---|
| Phase 1 | Days 1–15 | Primary ownership by original claimer, manager-approved. |
| **The Shuffle** | Day 16 | Auto-reassign via round-robin to a fresh peer on the same team. Previous owner excluded. *(Already built — keep as-is.)* |
| Phase 2 | Days 16–29 | Ownership by second executive for fresh follow-up. |
| **The Expiry** | Day 30 | Auto-move to `DeadPool`. Lead becomes invisible to the sales floor. **[Build this — currently missing.]** |
| **Recovery** | Post-Day 30 | Admin Head/Business Head reassigns from `DeadPool` to OJT (On-Job Training) staff for practice. **[Build this — currently missing.]** |
| **Urgency Cue** | Day 14–15 | Clock icon appears on the lead card warning of the impending Day-16 shuffle. **[Build this — currently missing.]** |

Leads are never auto-assigned to a user who is on approved Leave or a scheduled Week-Off (cross-reference `UserProfile` leave data before shuffle/assignment).

---

## 5. Power Hierarchy & Approval Chain

**Full chain (build all levels, not a flat admin/user split):**
Executive → Manager (Team Lead) → Sales Director → Area Manager → Regional Manager → VP → Business Head → CEO

- **Recursive claim approval:** Every lead claim requires sign-off from the claimer's immediate reporting manager, walking up the chain as configured per tenant.
- **Approval cap:** Approval logic stops at Business Head. CEO role is **analytical/read-only** — no tactical approval actions.
- **Admin Head:** Master config, security audit, global timers (shuffle window, expiry window), `DeadPool` access.
- **Admin:** HR operations (onboarding/offboarding), attendance audit, general audit review — separate from Admin Head, not merged.
- **Founder role:** Should exist as an **assignable role in the database**, not a hardcoded email in source code. Grants full bypass of RLS/firewalls, but must be revocable/rotatable through the same role-management UI as any other admin role — no permanent hardcoded identity.

---

## 6. Security — "The Data Fortress"

- **List View masking:** Phone/email render as `********` in all list views.
- **Detail View unmask:** Full contact data revealed only on record open, every unmask event logged to `AuditEntry` (who, when, which record).
- **Dynamic Watermarking:** Full-app diagonal overlay, 5% opacity, on every screen containing lead data. String format: `[User Full Name] | [Employee ID] | [IP Address] | [Live Timestamp]`. Timestamp refreshes every 60 seconds. **The IP address field must be included** — this was present in the SSOT spec but missing from the earlier build; add it.
- **Anti-Scraping:**
  - 20 lead-profile opens in 5 minutes → trigger a CAPTCHA challenge before further opens.
  - 50 opens in 10 minutes → automated lockout, manager notified.
- **UI Lockdown:** Disable right-click context menu and text selection on lead detail screens as a *deterrent* layer. **Note for Base44 build:** this cannot fully block browser devtools or network-tab inspection — treat it as a soft deterrent for casual copy-paste, not a real data-leak prevention control. The masking + watermark + audit log are the actual security controls; UI lockdown is cosmetic hardening on top of them.
- **Screen-grab defense:** On tenant screens showing unmasked PII, apply CSS-based deterrents (e.g., blur-on-blur, hidden watermark that survives most screenshot tools). **Note for Base44 build:** literal screenshot/screen-recording *detection* has no reliable browser API — build the watermark to be screenshot-resistant instead of trying to detect the act of capturing.

---

## 7. Hot Lead Interrupt & Instant Lead Blur — build both, they are separate features

### 7a. Hot Lead Interrupt (the forced-attention mechanic)
- Real-time subscription listens for new/updated leads where `priority === 'hot'`.
- **Must render as a Frosted-Glass (Glassmorphism) full-screen blur** — `backdrop-filter: blur(...)` over the entire app background — **with a pulsing modal** (animated glow/border pulse) in the foreground.
- This is a hard visual requirement from the spec, not a plain solid-overlay modal. If the current component only does a flat overlay, update it to add the blur filter and pulse animation before this is considered complete.
- Modal must force a mandatory call disposition / acknowledgment before the rep can dismiss it or navigate elsewhere.

### 7b. Instant Lead Blur (webhook-drop mechanic — distinct from 7a)
- The moment a new lead lands via webhook (Facebook Lead Ads, Justdial, or any Connector Hub source), the **individual lead card** shown to the receiving executive renders blurred/glassmorphic until claimed.
- Once claimed, the blur clears and full lead detail becomes visible to the claimer per the masking rules in Section 6.
- This is a card-level effect on ingestion, separate from the app-wide Hot Lead Interrupt in 7a — build both, don't merge them.

---

## 8. Integration & Automation Hub

- **Webhook auto-capture:** Native connectors for Facebook Lead Ads and Justdial, standardized payload mapping into the `Lead` schema, extensible via Connector Hub for additional vendors.
- **WhatsApp Cloud API:**
  - Automated "Day 1" welcome message on lead entry.
  - Bulk revival broadcast to `DeadPool` leads — restricted to Admin Head/Business Head only.
- **In-App Call Recording:** Record outbound calls, auto-generate an AI summary (`Core.InvokeLLM`), auto-post summary to `AuditEntry`.
- **AI Lead Intro Draft:** One-click personalized outreach email generation.
- **AI Lead Hunting:** Prospect and score new leads using `Core.InvokeLLM` with internet context, feeding into `HuntedLead`.
- **RAG Nexus Engine:** Dual-engine semantic assistant — operational (`NexusLog`) and vertical-knowledge (`VerticalKnowledge`) — with cited, grounded responses and persisted conversation history.
- **Manager Email Reports:** Auto-trigger on every lead disposition action.
- **Follow-Up Reminders:** Scheduled email nudges for upcoming follow-ups.

---

## 9. HR & Performance Management

- **Geo-Fenced Attendance:** Punch-in/out valid only within designated GPS coordinates — build as its own `AttendanceLog`, distinct from the field-visit `VisitLog` check-in.
- **Consolidated Ranking Score:** Real-time leaderboard weighted **40% Lead Utilization + 60% Closed Revenue.** Both components must be computed and combined — not revenue-only.
- **360° User Profile:** Photo, DOB, DOJ, anniversary, official caller ID, leave balances (paid/unpaid/exhausted), resignation tab.
- **Interactive Org-Chart:** Visual flow-chart showing the user's peers and full upward reporting line to CEO.
- **Rotational Week-Offs:** Managed by Team Lead/Manager; system must exclude on-leave or on-week-off users from automated lead assignment and shuffle.
- **Industry Masking Toggle:** One-click relabeling of terminology (e.g., "Patient" for healthcare, "Student" for education) — this depends on the `VerticalKnowledge` generalization in Section 3; do not hardcode one vertical's terminology into the schema.

---

## 10. User Experience & Aesthetics

- **Design language:** "Premium Subtle" — Deep Midnight Blue sidebar, Light Slate background, Brushed Gold/Emerald accents.
- **Typography:** Cormorant Garamond (headings/display), Inter (body/UI).
- **List View Columns:** Name | Status (color-coded) | Masked Email | Masked Phone | Last Comment | Last Follow-up | Next Follow-up (urgency-highlighted) | Lead Age.
- **Contextual 1-Click WhatsApp:** Pre-fills message templates based on lead age (e.g., Day-15-specific message).
- **Clock icon:** Appears Day 14–15 on lead cards nearing shuffle (see Section 4).

### Color Palette
| Token | Hex | Usage |
|---|---|---|
| Soft Linen | `#FAFAF7` | Page canvas, card backgrounds |
| Platinum Silver | `#E2E8F0` | Borders, dividers |
| Midnight Onyx | `#0C0F17` | Sidebar background, primary text |
| Deep Charcoal | `#1A1F2C` | Active nav item background |
| Deep Emerald | `#0F5132` | Primary accent, active states |
| Deep Imperial Blue | `#1A3B8A` | Vault monogram, buttons |
| Steel Gray | `#7F8C9D` | Subtitles, secondary text |

---

## 11. Management & Audit

- **Immutable Audit Trail:** Every status change, call recording, transfer, unmask event, and claim approval logged with timestamp.
- **History Lockdown:** Records are read-only for all roles except Admin Head.
- **Status Snapshotting:** System should be able to show "Status 7 Days Ago" vs. "Current Status" to visualize pipeline movement.
- **Off-Boarding Kill-Switch:** One-click deactivation for resigned employees, triggers a Bulk Reassignment Wizard to redistribute their leads immediately.
- **Territory Integrity:** Automated cross-vertical deduplication to prevent duplicate claims / lead hoarding across teams.

---

## 12. Multi-Tenant Architecture

- Each `Tenant` has a unique `tenant_id`.
- All tenant-scoped entities (`Lead`, `Team`, `CallLog`, etc.) carry `tenant_id` for isolation — enforced in every query, not just at the UI layer.
- Tenant self-registration via a public `/onboarding` route creates a blank, zero-data workspace.
- Watermark and currency/region settings resolve from the user's `Tenant` record.

---

## 13. Build Priority (for sequencing in Base44)

**P0 — core mechanic gaps, build first:**
- Day-30 Expiry + `DeadPool` + OJT Recovery (Section 4)
- Glassmorphism blur + pulsing modal on Hot Lead Interrupt (Section 7a)
- Instant Lead Blur on webhook-dropped leads (Section 7b)
- Full approval hierarchy, Admin Head vs. Admin split (Section 5)

**P1 — security and integrity completeness:**
- Anti-scraping captcha/lockout (Section 6)
- Watermark IP address field (Section 6)
- Territory dedup, off-boarding kill-switch (Section 11)

**P2 — HR, currency, and integrations:**
- 360° profile, org chart, geo-fenced attendance, weighted leaderboard (Section 9)
- Multi-currency/FX engine (Section 2)
- WhatsApp Cloud API, call recording + AI summary (Section 8)

**Note on soft controls:** UI Lockdown and screen-grab "detection" should be built as best-effort deterrents per the notes in Section 6 — do not represent them to clients as guaranteed prevention, since no browser-based implementation can fully guarantee either.

---

*End of Lead Flow Final Build Specification v2.1 — ready for Base44 implementation.*
