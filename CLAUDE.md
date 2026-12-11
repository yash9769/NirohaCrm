# CLAUDE.md — Niroha Solar CRM, Quotation & Billing

Living project record. **Update this file whenever a decision is made or an open question is answered.**

## Brief
Web CRM for **Niroha** (Niroha Ecotech Foundation / Niroha Solar Solutions, Belapur, Navi Mumbai), delivered by **SecurTotal Tech LLP**. Takes a solar lead through to a quotation and a printed bill. It must run for years with **no developer and no running cost**.

## Hard constraints (do NOT change without asking the user)
- Firebase **Spark (free) plan only**: Hosting, Firestore, Auth. No Cloud Functions, no paid services, no billing account.
- Static web app (React or Next.js static export) on a **dedicated subdomain** of the client's existing domain, separate from the attendance system, with **its own login**.
- Quotation formula engine runs **in the browser**. Printing uses browser print / Save-as-PDF. No server-side PDF tools.
- **Pin every dependency version** (exact, no `^`/`~`; commit the lockfile). Prefer boring, stable libraries.
- **Firestore security rules enforce all access**; roles: `admin` and `staff`.

## Scope
1. Lead-to-sale pipeline: New Lead, Contacted, Site Visit, Quotation Sent, Negotiation, Won, Lost. Follow-ups, site-visit log, history of every interaction and status change.
2. Customer/contact DB for individuals (B2C) and companies (B2B), with communication history and linked quotations and bills.
3. Editable component pricing catalog. New quotations pull the latest rate; admin can override a rate per quotation.
4. Formula-based quotation engine: admin picks components and variables; price calculated using the client's existing formula logic.
5. Quotation and bill generation from a lead or customer record.
6. Dual-mode printing from the same record: detailed (every component and rate) and summary (final payable amount only).
7. Optional GST-ready fields: CGST, SGST, IGST breakup and HSN codes.
8. Sales dashboard: leads by stage, quotations per month, bills generated, revenue won.
9. Deploy on the subdomain, then testing and a user manual for handover.

## Working rules
- Small steps; run the emulator tests; **commit after each step**.
- Phase 1 (current): design only — repo structure, screens, data model, security rules + emulator tests, free-plan risk list. **Stop for user review before writing any app code.**
- Do not build the quotation engine until the open questions below are answered.
- Develop on branch `ccr-e00e0748-w8odbh`; open a draft PR after pushing.

## Open questions (user must answer / obtain from client)
- [ ] Client's actual **formula logic and sample quotations** (user to get from client). Blocks the engine.
- [ ] Are **GST fields required**? (Designed as optional/toggle in the meantime.)
- [ ] Which **subdomain**? User will provide shortly. Needed for Auth authorized domains and deploy.
- [ ] **Bill model** (one per quotation vs staged; payment tracking) — user will say later. Do not build bills UI until answered.
- [ ] Remaining free-plan items (backups = manual JSON export; no photo uploads; no email/SMS) — proceeding with defaults in `docs/free-plan-risks.md` unless user objects.

## Decisions log
| Date | Decision |
|------|----------|
| 2026-12-03 | Project started; CLAUDE.md created from brief. |
| 2026-12-03 | Tooling pinned: firebase-tools 15.38.0, firebase 13.4.0, @firebase/rules-unit-testing 6.0.0, vitest 5.1.2, typescript 7.0.2 (`save-exact=true`). Run rules tests with `npm run test:rules` (needs Java; emulator verified working). |
| 2026-12-03 | PROPOSED (awaiting review): React+Vite SPA; money as integer paise; roles in `users/{uid}` (no custom claims on Spark); quotation numbers assigned at issue via per-FY counter docs; issued quotations/bills are frozen; history (`interactions`) is append-only; no hard deletes. See `docs/architecture.md`, `docs/data-model.md`. |
| 2026-12-03 | Firestore rules + 59 emulator tests written (`firestore.rules`, `tests/rules/`). |
| 2026-12-03 | USER CONFIRMED: separate Firebase project from attendance system; permission defaults accepted (staff draft/issue quotations without overrides, admin-only overrides and bills, staff see all leads/customers); stack = best-fit, I chose **React + TypeScript + Vite static SPA**. |
| 2026-12-03 | Building order: app scaffold -> auth/users -> leads+interactions -> customers -> catalog -> dashboard. Quotation engine/quotations/bills/print wait for formula + bill answers. |
| 2026-12-03 | Built & e2e-verified (real browser + emulators): auth + roles, user admin, leads (board/list, history, follow-ups, site visits, stage changes with mandatory history), customers (B2C/B2B, GSTIN/PAN, contacts, lead conversion), catalog with rate history, dashboard, settings (company profile, GST toggle, JSON backup). |
| 2026-12-03 | Rules change: all active users may read the user directory (names for timelines). |
| 2026-12-03 | Dashboard avoids composite indexes: counts per stage; revenue from `leads where wonAt >= FY start` filtered client-side. Only `interactions` composite indexes needed. |
| 2026-12-03 | Backup is export-only (JSON download). Restore is a developer task (documented later) because import must obey the rules. |
| 2026-12-03 | User asked to create `main` (from first commit) and open draft PR #1. Repo default-branch change is blocked from this environment; user can switch it in GitHub settings. |
| 2026-12-03 | Quotation engine: pure TS in `src/engine`, integer paise, formula registry. `standard_v1` is a labelled DEFAULT placeholder (qty x rate, proportional discount, per-line GST, round to whole rupee) until the client's formula arrives; it will be added as a new formula id, old quotations keep theirs. Invariants test proves engine output always satisfies the rules' totals checks. |
| 2026-12-03 | Quotations built & e2e-verified: builder (from lead/customer/picker, catalog lines, admin-only rate override with reason, refresh rates, discount, GST intra/inter when enabled), issue in a transaction (gapless `QT/<FY>/<nnnn>`, freezes doc, logs a history entry), accept/reject/cancel, revisions as new drafts, Detailed/Summary A4 print with amount in words. PDFs checked visually. |
| 2026-12-03 | UI redesigned after user feedback ("looks bad"): hand-written CSS design system in `src/styles.css` (no UI-kit dependency), sidebar app shell with phone drawer, shared components in `src/components/ui.tsx` + inline SVG icons in `Icon.tsx`. Pipeline board, stage stepper, activity timeline, KPI tiles + bar/column charts (single-hue brand green `#169a6b`, validated with the dataviz palette checker), modal dialogs, tabs, status badges. Also fixed: board fits laptop width, timeline line-break bug, phone menu, Move-stage defaults to next stage, Edit/Issue hidden on drafts you can't edit, friendly add-user errors, Escape closes dialogs. |
| 2026-12-03 | UI rebuilt again (v3) at user request with the **frontend-design** skill (the requested "UI UX Pro Max" skill is not installed in the account or plugin catalog). Plan + review in `docs/ui-design.md`: PV-cell blue `#1B2A4A` rail with busbar-grid texture, Marigold `#F0A500` single accent, Mukta (Ek Type, Mumbai; Devanagari support) + Barlow Semi Condensed for figures, both self-hosted via pinned `@fontsource/*` 5.3.0 (OFL). Dashboard leads with a kW headline + today's follow-ups; pipeline shown in kW (aggregation `sum(systemSizeKw)` per stage, composite index `leads(stage, systemSizeKw)` declared). Stage shown as a 6-step progress meter. Removed ALL-CAPS labels, middle-dot strings, card-per-section layout. |
| 2026-12-03 | Accessibility pass (design:accessibility-review skill + automated Playwright scan of 11 screens): AA contrast tokens adjusted (ink-3 `#646c7c`, leaf `#18703f`, placeholder `#6e7686`), skip link, per-page titles, labelled search/note fields, focus ring on date pickers, modal focus move/trap/restore, aria-pressed on toggles, screen-reader table behind the quotations chart, 44px touch targets on phones, no reflow overflow at 200% zoom. |
| 2026-12-04 | USER: usage is ~50/50 PC and phone; every button must be visible and accessible on both. Added a layout audit (`npm run test:layout`, `tests/e2e/layout.cjs`): 17 screens/states at 360, 390, 1280 and 1366 px; fails if any button/link/field/tab is cut off (needs sideways scroll), covered, or under 44x44 px on phones. Fixes: tables become stacked cards on phones; board shows a stage picker + one stage at a time on phones and fits 1280 px laptops (narrower rail); lead/customer pages put actions before the activity history on phones; quotation items stack with qty/rate side by side; sticky total + Save bar in the quotation builder; A4 quotation scaled to the phone width; tabs wrap; closed phone menu is truly hidden (no tabbing into it); Call buttons on lead/customer pages; scroll padding so the sticky top bar never covers a focused field. Result: 70 of 70 screen x size checks pass. |
| 2026-12-05 | USER asked for a look like a reference dashboard (codexrui.com dashboard-v62; site unreachable from the sandbox, so built from the user's screenshots): UI v4 = warm greige page, cream rounded cards, black primary actions, deep-green accent, pastel stat icons. Floating icon-only rail with hover tooltips (labels visible in the phone drawer), slim header with pill search (`/leads?q=` search) + round New-lead button, floating bottom nav on phones (hidden on new/edit forms). Dashboard rebuilt: count-up stat cards with real month-on-month chips, pipeline column chart (kW per stage, hover/tap highlights a hatched bar with tooltip; horizontal bars on phones), self-drawing donut, recently won, follow-ups, quotations per month. Motion (plain CSS, no dependency): fade-up on pages/cards/rows, bars pop with overshoot, donut draws, numbers count up; Refresh button reloads data and replays all of it; disabled for `prefers-reduced-motion` and print. Barlow font removed (Mukta only). Layout audit still 70/70. |
| 2026-12-10 | UX enhancements: confirmation toasts (aria-live) for stage moves, logging, follow-ups, quotation actions, catalog and users; issuing a quotation from a lead moves the lead to Quotation Sent in the same transaction (with the required stage-change history entry; 2 new rules tests, 61 total); duplicate-phone warning on new leads (leads + customers); "Send on WhatsApp" (wa.me link with prefilled message; PDF attached by the user) on issued quotations; admin-only custom (non-catalog) quotation items; revisions get a fresh validity period; dialogs render in a portal (no nested forms). Layout audit now includes the custom-item dialog (74/74). |
| 2026-12-11 | USER: "build all these and enhance uiux". Built: admin-only archive/restore for leads and customers (rules-enforced; dashboard subtracts archived), lead assignment (new leads default to creator) + "My leads" + sort, load-more paging on leads/customers/quotations (100 per page, `src/firebase/paging.ts`), CSV export (UTF-8 BOM for Excel, formula-injection guard, `src/firebase/csv.ts`), header search across leads/customers/quotations (prefix queries on automatic indexes) with `/` shortcut, drag-and-drop board + Move dialog (Won/Lost ask for details; keyboard/touch alternative = Move button), "Your account" dialog with change-own-password (re-authenticates), in-app confirm dialogs replacing browser confirm/prompt, skeleton loaders, quick follow-up chips, phone Filters toggle. Fixed: stale user-directory cache across sign-ins/new users. Rules tests 65. `docs/user-manual.md` written. Layout audit extended (search, Move dialog, account dialog, confirm dialog). NOT built: restoring a backup (import cannot satisfy the rules), permanent deletion of logins (needs Admin SDK/console). |
| 2026-12-11 | UI v5 "Bright solar" at user request ("use uiux pro skill and enhance the uiux fully"; the named skill does not exist, so frontend-design + design:accessibility-review were used). User picked the direction after disliking v4's colours, floating icon-only menu and emptiness. Light blue-white page, Night navy `#0B1B3A` full labelled sidebar (amber `#FFB020` active item, user card at the bottom; icon rail with tooltips at 861-1100 px; drawer + floating bottom bar on phones), amber primary buttons with navy text, Sky `#1F6FEB` focus ring. Dashboard opens with a sunrise hero (greeting, summary sentence, quick actions) then four gradient-icon stat tiles (open leads, quotations, revenue, follow-ups due), amber bar chart with a navy hatched highlight, multi-colour donut, illustrated empty states. Board lanes get stage colours; card Call/Move buttons are icon-only on desktop (labels on phones). Sign-in page has a sunrise panel. All text pairs pass AA (table in `docs/ui-design.md`). Verified: typecheck, e2e smoke, layout audit (nothing cut off at 360/390/1280/1366 px), a11y scan. |

## Not built yet (blocked)
- Client's real formula (placeholder `standard_v1` in use) — needs formula + sample quotations.
- Bills UI and bill printing — needs the bill-model answer (rules already exist).
- Deployment: needs the subdomain and the new Firebase project.
- Not yet done: CI pipeline (tests run locally only), backup restore, test on real phones after deployment.

## Status
Phase 1 approved. Phase 2: all modules except bills are built and tested (quotation formula is a placeholder). Waiting on: subdomain, formula + sample quotations, bill model.
