# Free-plan (Spark) risks and decisions needed

Numbers below are from my knowledge of Firebase's published free quotas and **must be re-checked against the current Firebase pricing page before sign-off** (Google has changed free-tier terms before — see risk 1).
Each item: **risk → proposed mitigation → what I need from you.**

## A. Could stop the system or lose data
1. **Free-tier terms change over the years.** Precedent: Cloud Storage now needs the paid plan for new buckets. → We use only Hosting, Firestore, Auth; no Storage, no Functions. Static build can be re-hosted anywhere if Hosting ever changed. *No action, but the client should know this is outside our control.*
2. **No automatic backups on Spark.** Managed Firestore export/PITR needs billing. A mistaken bulk edit or a lost Google account = data loss. → Build an admin **"Export all data (JSON)"** button + import/restore, and add a "last backup" reminder on the dashboard; manual user-manual step: monthly export saved to the client's Drive. **Decision: OK to rely on a manual monthly backup?**
3. **Account ownership / bus factor.** The Firebase project lives under one Google account. → Create the project under a **client-owned Google account**, with SecurTotal as additional Owner; document recovery. **Who owns the Google account?**
4. **Daily quota exhaustion.** Spark Firestore: ~50k reads / 20k writes / 20k deletes per day, 1 GiB storage; when exceeded, reads fail until the daily reset. → Paginate lists; no unbounded realtime listeners; dashboard uses count/sum aggregation queries; cache catalog in memory per session. Estimated usage for a small sales team (<10 users) is far below this, but rules `get()` lookups (user role) also bill as reads → roughly +1 read per request. **How many staff and how many leads/month do you expect?**
5. **Hosting limits:** ~10 GB storage and ~360 MB/day transfer on Spark. A small SPA (<2 MB) serves thousands of loads/day. Fine.

## B. Security limits of the free stack
6. **Roles live in Firestore, not in the login token** (custom claims need Cloud Functions / Admin SDK). Works, costs one extra billed read per operation, and a role change takes effect immediately (good).
7. **Cannot fully stop strangers signing up in Firebase Auth.** They'd get an Auth account but, thanks to the rules, **zero data access** (tested). I'm not certain the "disable sign-up" switch is available without upgrading to Identity Platform (paid) — will check at deploy. → Rules are the real control.
8. **Staff accounts: admin cannot reset passwords or delete Auth users from the app** (needs Admin SDK). → Admin adds staff via the app (secondary Firebase app instance creates the Auth user + `users` doc); "forgot password" email handles resets; deactivation is `users.active=false` (instant, rules enforce). Hard-deleting an Auth user needs the Firebase console. *Acceptable?*
9. **First admin is created by hand in the console** (bootstrap). Documented in manual.
10. **Rules can't recompute line totals**, only verify totals arithmetic/immutability/GST consistency (see data-model.md). A staff member with a modified browser could write inconsistent line maths into their own draft; only issued totals are checked for arithmetic. Accepted for an internal tool.
11. **Personal data** (customer names, phones, addresses, GSTIN) — India's DPDP Act applies. Access is limited to active users; no public pages; no analytics SDK. *Client should confirm retention expectations.*

## C. Functional limits (things the free plan can't do)
12. **No file uploads (no Storage):** site-visit **photos, documents, logo upload are not possible**. Logo ships as a static file in the build; site-visit log is text/date/outcome only. *Is that acceptable, or do you want photo links (e.g. Google Drive URLs pasted into the log)?*
13. **No server-side email/SMS/WhatsApp** (no Functions). Quotes are sent by the user (print/PDF, then attach manually; `wa.me`/`mailto:` links can prefill). *Acceptable?*
14. **No server-side scheduled jobs:** follow-up reminders show in-app (Today's follow-ups, overdue badge) only — no push/email reminders.
15. **No full-text search:** prefix search on name and exact/prefix phone only.
16. **PDF = browser print.** Layout may differ slightly between Chrome/Edge/Firefox; we'll test Chrome + Edge and recommend Chrome for printing.
17. **Concurrent numbering** relies on a client batch against a counter doc; races are rejected and retried (tested). Numbers are gapless; they are consumed only at *issue*.

## D. Maintenance with no developer
18. **Dependency rot:** exact pins + committed lockfile; the deployed static bundle keeps working regardless of npm. Firebase JS SDK major upgrades are optional. We'd document the 3-command rebuild/deploy.
19. **Firestore indexes:** composite indexes are declared in `firestore.indexes.json` and deployed with the app; a missing index shows as a console error with a link, documented in manual.
20. **Financial-year rollover:** numbering is keyed by FY (`2026-27`), so April rollover needs no action.

## Decisions I need before building the app
| # | Question | My default if you don't say |
|---|---|---|
| 1 | **Separate Firebase project** from the attendance system (own Auth user pool, own quotas, own bill-shock isolation)? | **Yes, separate project** — strongly recommended |
| 2 | Subdomain? | — (blocks deploy, Auth authorized domains) |
| 3 | GST fields required? | Built as an on/off setting, off by default |
| 4 | Client formula + sample quotations | — (blocks the engine) |
| 5 | Who creates quotations: staff can draft (no overrides) and issue; admin alone can override rates and create bills. OK? | As described |
| 6 | Staff see all leads/customers (small team), or only their assigned ones? | See all |
| 7 | Bills: one per quotation, or staged (advance / milestone)? Do you need payment tracking beyond paid/unpaid? | Staged allowed (≤ quotation total); paid/unpaid only |
| 8 | Backups = manual monthly JSON export (item 2)? | Yes |
| 9 | Site-visit photos not supported (item 12)? | Text only |
| 10 | React + Vite SPA rather than Next.js static export? | Vite SPA |
