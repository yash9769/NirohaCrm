# Niroha Solar CRM: user manual

For the Niroha sales team and the administrator. No technical knowledge needed.
Screens and buttons are named exactly as they appear in the app.

> **Not available yet** (waiting on the client): *Bills*, and the client's own price formula. Until the formula is added, prices are quantity × rate, minus discount, plus GST, rounded to the whole rupee.

## 1. Signing in
1. Open the CRM address your administrator gave you, on a phone or a computer.
2. Enter your email and password, then **Sign in**.
3. Forgot your password? Click **Forgot password?**, type your email first, and follow the email.
4. To change your password: click your **initials** (computer, bottom of the left menu) or open the **menu** button on a phone and tap your name, then **Your account**.

If you see **No access**, your account is switched off. Ask the administrator.

## 2. Finding your way
- **Computer:** the icons on the left are Dashboard, Leads, Customers, Quotations and Catalog. Hover an icon to see its name. Administrators also see Users and Settings.
- **Phone:** the bar at the bottom has the same pages. The three-line button opens the full menu.
- **Search box (top):** type at least two letters of a name, company, phone number or quotation number, then press Enter. On a computer, press **/** to jump to the box. Search finds records that **start with** what you typed.
- **Dashboard:** open leads, quotations this month, revenue won, the pipeline by stage, today's follow-ups. **Refresh** reloads the figures.

## 3. Leads (every enquiry)
1. **Leads → New lead.** Name and phone are enough. If the phone number already exists, a warning shows who it belongs to. You can still save.
2. Open a lead to see everything about it. From there you can:
   - **Log** a call, WhatsApp, email, meeting, site visit or note. For a site visit, add the date and what you found.
   - **Move stage.** *Lost* asks for a reason and *Won* asks for the order value. Every move is written into the history and cannot be edited later.
   - **Next follow-up.** Pick a date, or tap **Tomorrow / In 3 days / Next week**. Leads due today appear on the dashboard.
   - **Assigned to.** New leads are assigned to the person who created them. Change it any time.
   - **Create quotation**, **Convert to customer**, **Call**.
3. **Leads page:**
   - **Board:** one column per stage. **Drag a card** to another column, or tap **Move** on the card. On a phone, pick a stage at the top.
   - **List:** a table you can sort. **My leads** shows only yours. **Follow-up due** shows what needs a call today.
   - **Load more leads** appears when there are more than 100.
   - **Export CSV** downloads a spreadsheet that opens in Excel.

## 4. Customers
- **Customers → New customer**, or **Convert to customer** on a lead. Choose *Individual* or *Company or society*. Companies can have a GSTIN, a PAN and several contact persons.
- A customer page shows their quotations, leads and the full communication history. **Call** dials them.

## 5. Catalog (the price list)
- Everyone can see it. **Only administrators change it.**
- Changing a rate affects **new** quotations only. Issued quotations keep the rate they were created with. **History** shows every past rate and who changed it.
- Do not delete a component. Switch it off (untick *Active*) and it disappears from new quotations.

## 6. Quotations
1. Start from a lead, a customer, or **Quotations → New quotation**.
2. Pick components from the catalog and set quantities. Rates are copied into the quotation at that moment.
3. Fill in the system size, discount, validity and, if GST is on, same-state (CGST + SGST) or other-state (IGST).
4. **Save draft.** A draft can be edited and has no number yet.
5. **Issue quotation.** A number such as `QT/2026-27/0001` is assigned, and the rates, items and totals are **frozen**. If the quotation came from a lead at an early stage, the lead moves to *Quotation Sent*.
6. Print or share:
   - **Detailed** shows every item and rate. **Summary** shows only the final amount.
   - **Print / Save as PDF** uses your browser's print window. Choose *Save as PDF* as the printer.
   - **Send on WhatsApp** opens WhatsApp with a message ready. Attach the PDF you saved.
7. After issuing: **Mark accepted**, **Mark rejected**, or **Create revision**. To change a price, create a revision. It copies the quotation into a new draft with a fresh validity period.
8. Administrators can also change a rate for one quotation (a reason is required), add a **Custom item** that is not in the catalog, **Cancel** a quotation, or delete a draft.

## 7. Administrator tasks
- **Users → Add user.** Enter name, email, a temporary password and the role (Staff or Admin). Ask the person to use **Forgot password?** to set their own.
- **Deactivate** blocks a person at once. Their history stays. You cannot deactivate or demote yourself.
- **Archive** (lead or customer page) hides a record from lists and the dashboard without deleting anything. Turn on the **Archived** switch on the list to see it, and **Restore** to bring it back.
- **Settings.** Company name, address, GSTIN, bank details and default terms are printed on every quotation. The GST switch shows or hides tax columns.
- **Backup: do this every month.** Settings → **Download full backup (JSON)**. Save the file in the company Google Drive. The free plan has no automatic backup.

## 8. What staff can and cannot do
| | Staff | Admin |
|---|---|---|
| Leads, customers, history, follow-ups | Yes | Yes |
| Create and issue quotations (catalog rates) | Yes | Yes |
| Change a rate on one quotation, custom items | No | Yes |
| Edit the catalog and settings | No | Yes |
| Archive, cancel an issued quotation, manage users | No | Yes |
| Download backup | No | Yes |

## 9. Good to know
- **Nothing is ever deleted** from history. A mistake is corrected with a new note, not an edit.
- Money is saved in paise, so totals never drift by a rupee.
- Search matches the start of a word, not the middle. Use the first letters.
- The CRM cannot send automatic reminders or store photos, because it runs on the free plan.
- If a button says *refused*, you probably lack permission for that action. Ask an administrator.
