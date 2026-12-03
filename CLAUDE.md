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
- [ ] Which **subdomain**? (Needed for Auth authorized domains and deploy.)
- [ ] Free-plan risk decisions (10 items in the table at the bottom of `docs/free-plan-risks.md`): separate Firebase project, staff vs admin permissions, bill model, backups, no photo uploads, Vite vs Next.

## Decisions log
| Date | Decision |
|------|----------|
| 2026-12-03 | Project started; CLAUDE.md created from brief. |
| 2026-12-03 | Tooling pinned: firebase-tools 15.38.0, firebase 13.4.0, @firebase/rules-unit-testing 6.0.0, vitest 5.1.2, typescript 7.0.2 (`save-exact=true`). Run rules tests with `npm run test:rules` (needs Java; emulator verified working). |
| 2026-12-03 | PROPOSED (awaiting review): React+Vite SPA; money as integer paise; roles in `users/{uid}` (no custom claims on Spark); quotation numbers assigned at issue via per-FY counter docs; issued quotations/bills are frozen; history (`interactions`) is append-only; no hard deletes. See `docs/architecture.md`, `docs/data-model.md`. |
| 2026-12-03 | Firestore rules + 59 emulator tests written (`firestore.rules`, `tests/rules/`). |

## Status
Phase 1 (design + rules) complete, **awaiting user review**. No app code written yet.
