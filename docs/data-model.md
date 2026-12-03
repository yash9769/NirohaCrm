# Firestore data model (PROPOSAL — for review)

Conventions
- **Money = integer paise** everywhere (₹1,234.50 → `123450`). Never floats.
- Timestamps are Firestore `Timestamp`; `createdAt`/`updatedAt` are set with `serverTimestamp()` and the rules require `== request.time`.
- No hard deletes except draft quotations (admin) — everything else is deactivated/archived/cancelled, so history stays intact.
- Search: no full-text on Spark. Each searchable record stores `nameLower`; the UI does prefix queries (`>= q`, `<= q + ''`) and phone exact/prefix.
- Roles live in `users/{uid}.role` (no custom claims — those need the Admin SDK/Cloud Functions, which Spark lacks).

## Collections
### `users/{uid}` — uid = Firebase Auth uid
`email, displayName, role: 'admin'|'staff', active: bool, createdAt, createdBy`
All active users can read the directory (names for timelines); only admin writes. First admin is created by hand in the Firebase console (bootstrap). Anyone who self-registers in Auth has **no** users doc ⇒ no access.

### `leads/{leadId}`
`name, nameLower, phone, email?, customerType: 'individual'|'company', companyName?, address?, city?, pincode?, source?, systemSizeKw?, monthlyBill?, roofType?, notes?, stage, stageUpdatedAt?, lastStageChangeId?, assignedTo?(uid), nextFollowUpAt?, nextFollowUpNote?, customerId?, lostReason?, wonValue?(paise), wonAt?, archived?, createdBy, createdAt, updatedAt`
Stages: `new_lead, contacted, site_visit, quotation_sent, negotiation, won, lost`.
**Every stage change must be accompanied by a `stage_change` interaction** written in the same batch; the rules check it via `getAfter()` (`lastStageChangeId` must point to a matching interaction), so history cannot be skipped.

### `interactions/{id}` — append-only history (never updated or deleted)
`type: call|whatsapp|email|meeting|site_visit|note|stage_change|document, leadId?, customerId?, body, fromStage?, toStage?, quotationId?, billId?, visitAt?, outcome?, createdBy, createdAt`
One collection so a lead timeline (`where leadId ==`) and a customer's communication history (`where customerId ==`) are both single-field queries. Site-visit log = interactions of type `site_visit`. Corrections are new notes, not edits.

### `customers/{customerId}`
`type: 'individual'|'company', name, nameLower, companyName?(required for company), phone, email?, address?, city?, pincode?, gstin?(validated format), pan?, contacts?[{name,phone,email,designation}], notes?, archived?, createdBy, createdAt, updatedAt`

### `components/{componentId}` — pricing catalog (admin write)
`name, nameLower, category, unit, rate(paise), hsn?, gstRate?(%), active, rev(int, starts 1), notes?, createdAt, updatedAt`
`components/{id}/rateHistory/{rev}`: `rate, rev, changedBy, changedAt` — append-only. Changing `rate` requires `rev+1` and the matching history doc in the same batch (enforced by rules).

### `formulas/{key}_v{n}` — versioned formula definitions (admin create; immutable)
`key, version, name, definition(map), note?, createdBy, createdAt`
**Contents are TBD until the client's formula logic is provided.** `settings/app.activeFormulaId` points at the version new quotations use.

### `quotations/{id}`
`status: draft|issued|accepted|rejected|cancelled`
`number?, seq?, fy?` (assigned **only at issue**), `leadId?, customerId?, revisionOf?, revision(int)`
`customerSnapshot{name,phone,address,gstin,...}` · `formula{id,version,definition}` · `variables{…}` · `lines[{componentId,name,unit,hsn,gstRate,qty,catalogRate,catalogRev,rate,rateSource:'catalog'|'override',amount,…}]` · `totals{subtotal,discount,taxable,cgst,sgst,igst,roundOff,grandTotal}` · `gst{enabled,mode:'intra'|'inter'}` · `hasOverride, overrideReason?` · `pricedAt` · `validUntil?, notes?, terms?` · `createdBy, createdAt, updatedAt, issuedAt?, issuedBy?, statusNote?, statusUpdatedAt?`

### `bills/{id}`
Created from a quotation; **copies** `customerSnapshot, lines, totals, gst, variables` (a bill never reads the catalog or quotation again).
`number, seq, fy, status: issued|paid|cancelled, quotationId, quotationNumber, leadId?, customerId?, billDate, dueDate?, paymentNote?, paidAt?, statusNote?, createdBy, createdAt, updatedAt`

### `counters/{quotation|bill}-{YYYY}-{YY}` — gapless numbering per financial year
`{ value: int }`. Issuing quotation #n requires, in the same batch, counter going from n-1 → n (`getAfter`/`get` in rules). Two people issuing simultaneously: one batch fails, the client retries with the next number. Numbering is only consumed at issue, so deleting drafts never leaves gaps.

### `settings/company`, `settings/app` (admin write, all active read)
`company`: name, address, phone, email, gstin, pan, bank{…}, terms, logoPath, gstEnabled.
`app`: activeFormulaId, fyStartMonth(4), defaultValidityDays, numbering prefixes.

## How a quotation freezes its rates
1. **Create (draft):** the client reads the *current* catalog rate for each chosen component and **copies** name, unit, HSN, GST %, `catalogRate`, `catalogRev` and the used `rate` into the line, plus the formula definition+version and variable values. The draft does *not* follow later catalog edits; "Refresh rates" is an explicit user action that re-snapshots.
2. **Override:** admin changes `rate` on a line (`rateSource:'override'`, `hasOverride:true`, reason required). Staff drafts must have `hasOverride:false` (rules). The original `catalogRate` stays on the line for audit.
3. **Issue:** draft → issued assigns the number. From then on the rules allow only `status/statusNote/statusUpdatedAt/updatedAt` to change — lines, rates, variables, totals, formula, customer snapshot are immutable. To change a price you create a **revision** (new doc, `revisionOf`).
4. **Bill:** copies the frozen lines/totals, so later catalog, formula or quotation-status changes never alter a printed bill.
5. Printing reads only the stored document; detailed and summary modes are two views of the same snapshot.

**What rules cannot do:** they verify structure, who/when, immutability, totals arithmetic (`grandTotal = taxable + cgst + sgst + igst + roundOff`, `taxable = subtotal − discount`, GST consistency) but cannot loop over `lines` to recompute from rates. A malicious *admin/staff* with the app's credentials could write wrong line maths. Accepted trade-off for an internal tool on Spark; the engine is the single place that computes.

## Query / index notes
Mostly single-field. Composite indexes needed (declared in `firestore.indexes.json` when the app is built): `leads(stage, updatedAt desc)`, `leads(assignedTo, nextFollowUpAt)`, `interactions(leadId, createdAt desc)`, `interactions(customerId, createdAt desc)`, `quotations(customerId, createdAt desc)`, `quotations(status, createdAt desc)`, `bills(createdAt desc)`.
