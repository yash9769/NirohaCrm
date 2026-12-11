# Architecture, repo structure and screens (PROPOSAL — for review)

## Stack (proposed; not a hard constraint, please confirm)
| Concern | Choice | Why |
|---|---|---|
| UI | **React + TypeScript, built with Vite** as a plain static SPA | Boring, no server runtime, output is a `dist/` folder for Firebase Hosting. Next.js static export adds a framework that must be upgraded for years; a Vite SPA does not need it. |
| Routing | React Router (BrowserRouter + Hosting rewrite to `/index.html`) | Standard. |
| Backend SDK | `firebase` modular JS SDK (Auth + Firestore only) | Required. |
| Quotation engine | Pure TypeScript module, **no dependencies**, money in **integer paise** | Unit-testable, no float rounding drift, runs in browser. |
| Printing | A4 print stylesheet (`@page`, `@media print`) + `window.print()` | Browser "Save as PDF". No PDF library. |
| Tests | Vitest (engine, UI logic) + Firebase emulator (rules) | |
| State/data | Small hand-written hooks over Firestore; no state library | Fewer dependencies to rot. |
| Styling | Plain CSS modules/one stylesheet | No UI-kit dependency. |

All versions pinned exactly (`.npmrc` has `save-exact=true`; lockfile committed).

## Repo structure
```
NirohaCrm/
├─ CLAUDE.md                 project brief, constraints, decisions (kept current)
├─ docs/                     architecture, data model, free-plan risks, (later) user manual
├─ firebase.json             hosting + firestore + emulator config
├─ .firebaserc               project alias (added once project/subdomain known)
├─ firestore.rules           ALL access control lives here
├─ firestore.indexes.json
├─ tests/rules/              emulator tests for firestore.rules   <-- built now
├─ src/                      (after review)
│  ├─ main.tsx, App.tsx, routes.tsx
│  ├─ firebase/              init, auth, typed collection helpers
│  ├─ domain/                TS types mirroring docs/data-model.md; stage list; money helpers
│  ├─ engine/                quotation formula engine (pure, tested) — blocked on client formula
│  ├─ features/
│  │  ├─ auth/  leads/  customers/  catalog/  quotations/  bills/  dashboard/  settings/  users/
│  ├─ print/                 QuotationPrint, BillPrint, detailed/summary modes, print.css
│  └─ components/            shared UI (tables, forms, dialogs)
├─ public/                   static assets (logo lives here: there is no Storage on Spark)
└─ tests/engine, tests/ui    vitest
```

## Screens per module
**Auth / Users (admin)**
Login · Forgot password · "Account disabled" notice · Users list (add staff, activate/deactivate, change role) · My profile.

**1. Leads / pipeline**
Pipeline board (7 columns, drag or "move to" menu; stage change asks for note, Lost asks reason, Won asks value) · Lead list (filters: stage, assignee, source, follow-up due; search by name/phone prefix) · Lead detail (summary, timeline of every interaction + stage change, add call/WhatsApp/meeting/note, schedule follow-up, site-visit log form, linked quotations/bills, "Create quotation", "Convert to customer") · New/Edit lead · Today's follow-ups.

**2. Customers**
Customer list (B2C/B2B filter, search) · Customer detail (contacts, communication history, linked leads, quotations, bills) · New/Edit customer (individual or company with GSTIN/PAN and multiple contact persons).

**3. Catalog (admin edit, staff read)**
Component list (category filter, active toggle) · Edit component (name, unit, rate, HSN, GST %) · Rate history per component.

**4/5. Quotations**
Quotation list · New quotation wizard (pick lead/customer → pick components + quantities → fill formula variables → live price → optional per-line rate override [admin] → review) · Quotation detail (status: draft/issued/accepted/rejected/cancelled; issue button freezes it; "Create revision"; "Create bill").

**5. Bills (admin create, staff read)**
Bill list · Create bill from an issued/accepted quotation · Bill detail (issued/paid/cancelled).

**6/7. Print**
Print preview page for a quotation or bill with a toggle **Detailed ⇄ Summary**, GST breakup / HSN columns shown only when GST is enabled in Settings; Print / Save as PDF button.

**8. Dashboard**
Leads by stage · quotations per month · bills generated per month · revenue won (month/FY) · follow-ups due. Uses Firestore aggregation queries (count/sum) to keep reads low.

**Settings (admin)**
Company profile (name, address, GSTIN, bank details, terms) · GST on/off · numbering/financial-year · Active formula version · **Backup: export all data to JSON** · Import/restore.
