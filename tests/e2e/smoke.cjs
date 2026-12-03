// End-to-end smoke test: real built app + real browser + Auth/Firestore emulators.
// Run with: npm run test:e2e   (builds with emulator flag, starts emulators, runs this file)
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');

const PROJECT = 'niroha-crm-test';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const PORT = 4173, URL = `http://127.0.0.1:${PORT}`;

async function seedAdmin() {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@niroha.test', password: 'secret123', returnSecureToken: true }),
  });
  const { localId } = await r.json();
  const f = (v) => ({ stringValue: v });
  const res = await fetch(`${FS}/users/${localId}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { email: f('admin@niroha.test'), displayName: f('Asha Admin'), role: f('admin'),
      active: { booleanValue: true }, createdAt: { timestampValue: new Date().toISOString() }, createdBy: f('bootstrap') } }),
  });
  assert.ok(res.ok, 'seed admin doc');
}

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
  try {
    await seedAdmin();
    for (let i = 0; i < 50; i++) { try { await fetch(URL); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const errors = []; globalThis.__page = page;
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('dialog', (d) => d.accept());

    // login
    await page.goto(URL);
    await page.fill('input[type=email]', 'admin@niroha.test');
    await page.fill('input[type=password]', 'secret123');
    await page.click('text=Sign in');
    await page.waitForSelector('text=Asha Admin (admin)');

    // create lead
    await page.click('a:has-text("Leads")');
    await page.click('text=+ New lead');
    await page.fill('label:has-text("Contact name") input', 'Ramesh Patil');
    await page.fill('label:has-text("Phone") input', '9820000000');
    await page.fill('label:has-text("Expected system size") input', '5');
    await page.click('button:has-text("Save")');
    await page.waitForSelector('h2:has-text("Ramesh Patil")');
    await page.waitForSelector('text=Lead created');

    // log a site visit
    await page.selectOption('form:has-text("Log interaction") select', 'site_visit');
    await page.fill('form:has-text("Log interaction") input[placeholder^="Outcome"]', 'roof suitable');
    await page.fill('form:has-text("Log interaction") textarea', 'Terrace RCC, no shadow');
    await page.click('form:has-text("Log interaction") button');
    await page.waitForSelector('text=outcome: roof suitable');

    // stage change (rules require the matching history entry — the app writes both in one batch)
    await page.selectOption('form:has-text("Move stage") select', 'contacted');
    await page.click('form:has-text("Move stage") button');
    await page.waitForSelector('text=New Lead → Contacted');
    await page.selectOption('form:has-text("Move stage") select', 'won');
    await page.fill('form:has-text("Move stage") input[placeholder^="Won value"]', '350000');
    await page.click('form:has-text("Move stage") button');
    await page.waitForSelector('text=Contacted → Won');
    await page.waitForSelector('text=₹3,50,000.00');

    // lost needs a reason: HTML required blocks submit; verify board placement instead
    await page.click('a:has-text("Leads")');
    await page.waitForSelector('.col:has(h4:has-text("Won (1)")) >> text=Ramesh Patil');

    // convert lead to customer, then edit the customer (company details + GSTIN)
    await page.click('.lead-card a:has-text("Ramesh Patil")');
    await page.click('button:has-text("Convert to customer")');
    await page.waitForSelector('button:has-text("View customer")');
    await page.click('button:has-text("View customer")');
    await page.waitForSelector('h2:has-text("Ramesh Patil")');
    await page.click('button:has-text("Edit")');
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Ramesh Patil'));
    await page.selectOption('label:has-text("Type") select', 'company');
    await page.fill('label:has-text("Company name") input', 'Patil Industries');
    await page.fill('label:has-text("GSTIN") input', '27ABCDE1234F1Z5');
    await page.click('button:has-text("+ Add contact person")');
    await page.fill('input[placeholder="Name"]', 'Meena Patil');
    await page.click('button:has-text("Save")');
    await page.waitForSelector('text=GSTIN: 27ABCDE1234F1Z5');
    await page.waitForSelector('text=Meena Patil');
    await page.fill('textarea >> nth=0', 'Sent brochure on WhatsApp');
    await page.click('form:has-text("Log communication") button');
    await page.waitForSelector('text=Sent brochure on WhatsApp');
    await page.click('a:has-text("Customers")');
    await page.waitForSelector('td:has-text("B2B")');

    // catalog: admin creates a component, changes the rate -> rate history gets a second entry
    await page.click('a:has-text("Catalog")');
    await page.click('button:has-text("+ New component")');
    await page.fill('label:has-text("Name") input', 'Mono PERC 550W Panel');
    await page.fill('label:has-text("Rate") input', '18000');
    await page.fill('label:has-text("HSN") input', '85414300');
    await page.fill('label:has-text("GST %") input', '12');
    await page.click('form:has-text("New component") button:has-text("Save")');
    await page.waitForSelector('td:has-text("₹18,000.00")');
    await page.click('button:has-text("Edit")');
    await page.fill('label:has-text("Rate") input', '17500.50');
    await page.click('form:has-text("Edit:") button:has-text("Save")');
    await page.waitForSelector('td:has-text("₹17,500.50")');
    await page.click('button:has-text("History")');
    await page.waitForSelector('td:has-text("v2")');
    await page.waitForSelector('td:has-text("v1")');

    // dashboard shows the won deal and stage counts
    await page.click('a:has-text("Dashboard")');
    await page.waitForSelector('.stat:has-text("Revenue won this FY (1 deals)")');
    await page.waitForSelector('.stat:has-text("₹3,50,000.00")');

    // settings + backup download
    await page.click('a:has-text("Settings")');
    await page.fill('label:has-text("GSTIN") input', '27ABCDE1234F1Z5');
    await page.check('label:has-text("Show GST fields") input');
    await page.click('form:has-text("Company profile") button:has-text("Save")');
    await page.waitForSelector('text=Saved.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Download full backup")')]);
    assert.match(dl.suggestedFilename(), /^niroha-crm-backup-\d{4}-\d{2}-\d{2}\.json$/);
    await page.waitForSelector('text=Backup downloaded');

    // quotation: build from customer, GST intra-state, issue (freeze + numbering), summary vs detailed print
    await page.click('a:has-text("Quotations")');
    await page.click('text=+ New quotation');
    await page.selectOption('label:has-text("Pick an existing customer") select', { label: 'Ramesh Patil (Patil Industries)' });
    await page.selectOption('select:has(option:has-text("Add component"))', { index: 1 });
    await page.click('button:has-text("Add")');
    await page.fill('tbody tr input >> nth=0', '2');
    await page.waitForSelector('text=Total payable: ₹39,201.00');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h2:has-text("Draft quotation")');
    await page.waitForSelector('.watermark');
    await page.click('button:has-text("Issue quotation")');
    await page.waitForSelector('h2:has-text("QT/")');
    assert.match(await page.innerText('h2 >> nth=0'), /QT\/\d{4}-\d{2}\/0001/);
    await page.waitForSelector('.items td:has-text("₹17,500.50")');       // detailed shows rate
    await page.waitForSelector('.totals td:has-text("CGST")');
    await page.waitForSelector('.words:has-text("Thirty Nine Thousand Two Hundred One")');
    // print stylesheet: app chrome hidden; optionally save PDFs for a visual check (E2E_PDF_DIR)
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('nav').isVisible(), false, 'nav hidden when printing');
    for (const el of await page.locator('.no-print').all()) assert.equal(await el.isVisible(), false, 'controls hidden when printing');
    if (process.env.E2E_PDF_DIR) await page.pdf({ path: `${process.env.E2E_PDF_DIR}/quote-detailed.pdf`, format: 'A4' });
    await page.emulateMedia({ media: 'screen' });
    await page.click('button:has-text("Summary")');
    await page.waitForSelector('.summary .big:has-text("₹39,201.00")');
    if (process.env.E2E_PDF_DIR) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: `${process.env.E2E_PDF_DIR}/quote-summary.pdf`, format: 'A4' }); await page.emulateMedia({ media: 'screen' }); }
    assert.equal(await page.locator('.items').count(), 0, 'summary must not list components/rates');
    assert.equal(await page.locator('button:has-text("Edit")').count(), 0, 'issued quotation has no Edit');
    // revision = new draft copy
    await page.click('button:has-text("Create revision")');
    await page.waitForSelector('h2:has-text("Edit draft quotation")');
    // admin override needs a reason
    await page.fill('tbody tr input >> nth=1', '15000');
    await page.waitForSelector('text=Reason for rate override');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('text=Enter a reason for the rate override.');
    await page.fill('label:has-text("Reason for rate override") input', 'Festival offer');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h2:has-text("Draft quotation")');
    await page.waitForSelector('text=revision 2');

    // user management: add staff, then confirm staff is blocked from the admin screen
    await page.click('a:has-text("Users")');
    await page.fill('input[placeholder="Full name"]', 'Sanjay Staff');
    await page.fill('input[placeholder="Email"]', 'staff@niroha.test');
    await page.fill('input[placeholder^="Temporary password"]', 'staffpass1');
    await page.click('button:has-text("Add")');
    await page.waitForSelector('td:has-text("staff@niroha.test")');
    await page.click('text=Sign out');
    await page.waitForSelector('h1:has-text("Niroha Solar CRM")');
    await page.waitForTimeout(500);
    await page.fill('input[type=email]', 'staff@niroha.test');
    await page.fill('input[type=password]', 'staffpass1');
    await page.click('text=Sign in');
    await page.waitForSelector('text=Sanjay Staff (staff)');
    assert.equal(await page.locator('a:has-text("Users")').count(), 0, 'staff must not see Users link');
    await page.click('a:has-text("Leads")');
    await page.waitForSelector('text=Ramesh Patil');
    // staff: can draft+issue a quotation, cannot change a rate, cannot issue an override draft
    await page.click('a:has-text("Quotations")');
    await page.click('text=+ New quotation');
    await page.selectOption('label:has-text("Pick an existing customer") select', { index: 1 });
    await page.selectOption('select:has(option:has-text("Add component"))', { index: 1 });
    await page.click('button:has-text("Add")');
    assert.equal(await page.locator('tbody tr input >> nth=1').isDisabled(), true, 'staff cannot edit rates');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h2:has-text("Draft quotation")');
    await page.click('button:has-text("Issue quotation")');
    await page.waitForSelector('h2:has-text("QT/")');
    assert.match(await page.innerText('h2 >> nth=0'), /0002/);   // gapless numbering continues
    await page.click('a:has-text("Quotations")');
    await page.click('tr:has-text("draft") a');                     // admin's override draft
    assert.equal(await page.locator('button:has-text("Issue quotation")').isDisabled(), true, 'override draft is admin-only to issue');

    assert.deepEqual(errors, [], 'no uncaught page errors');
    await browser.close();
    console.log('E2E SMOKE OK');
  } finally { server.kill(); }
})().catch((e) => { (globalThis.__page ? globalThis.__page.innerText('body').then((t) => console.error('BODY:', t.slice(0,500))) : Promise.resolve()).finally(() => { console.error(String(e).slice(0,300)); process.exit(1); }); });
