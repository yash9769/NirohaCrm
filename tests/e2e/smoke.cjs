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

let stopServer = () => {};
(async () => {
  // own process group, so the server (not just a wrapper) is stopped at the end
  const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  stopServer = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ } };
  try {
    await seedAdmin();
    // wait until the preview server really serves the app (not just any response)
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { const r = await fetch(URL); up = r.ok && (await r.text()).includes('id="root"'); } catch { /* not yet */ }
      if (!up) await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(up, 'preview server did not start');
    const browser = await chromium.launch();
    const page = await browser.newPage();
    const errors = []; globalThis.__page = page;
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('dialog', (d) => d.accept());

    const nav = (label) => page.click(`.nav a:has-text("${label}")`);
    const login = async (email, pw, name) => {
      await page.waitForSelector('h1:has-text("Sign in")');
      await page.waitForTimeout(300);
      await page.fill('input[type=email]', email);
      await page.fill('input[type=password]', pw);
      await page.click('button:has-text("Sign in")');
      await page.waitForSelector(`.me b:has-text("${name}")`, { state: 'attached' });
    };

    // login
    await page.goto(URL);
    await login('admin@niroha.test', 'secret123', 'Asha Admin');

    // create lead
    await nav('Leads');
    await page.click('.page-head a:has-text("New lead")');
    await page.fill('label:has-text("Contact name") input', 'Ramesh Patil');
    await page.fill('label:has-text("Phone") input', '9820000000');
    await page.fill('label:has-text("Expected system size") input', '5');
    await page.click('button:has-text("Save lead")');
    await page.waitForSelector('h1:has-text("Ramesh Patil")');
    await page.waitForSelector('.timeline >> text=Lead created');

    // log a site visit
    await page.click('.composer button:has-text("Site visit")');
    await page.fill('.composer label:has-text("Outcome") input', 'roof suitable');
    await page.fill('.composer textarea', 'Terrace RCC, no shadow');
    await page.click('.composer .row button');
    await page.waitForSelector('.timeline >> text=roof suitable');

    // stage change (rules require the matching history entry; the app writes both in one batch)
    const move = 'form[aria-label="Move stage"]';
    assert.equal(await page.inputValue(`${move} select`), 'contacted', 'Move stage defaults to the next stage');
    await page.click(`${move} button`);
    await page.waitForSelector('.timeline >> text=New Lead → Contacted');
    await page.selectOption(`${move} select`, 'won');
    await page.fill(`${move} input[aria-label="Won value"]`, '350000');
    await page.click(`${move} button`);
    await page.waitForSelector('.timeline >> text=Contacted → Won');
    await page.waitForSelector('text=₹3,50,000.00');

    // board placement
    await nav('Leads');
    await page.waitForSelector('.lane:has(.lane-head:has-text("Won")) .deal:has-text("Ramesh Patil")');

    // convert lead to customer, then edit the customer (company details + GSTIN + contact person)
    await page.click('.deal:has-text("Ramesh Patil") .deal-main');
    await page.click('button:has-text("Convert to customer")');
    await page.click('a:has-text("View customer")');
    await page.waitForSelector('h1:has-text("Ramesh Patil")');
    await page.click('.page-head a:has-text("Edit")');
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Ramesh Patil'));
    await page.selectOption('label:has-text("Type") select', 'company');
    await page.fill('label:has-text("Company name") input', 'Patil Industries');
    await page.fill('label:has-text("GSTIN") input', '27ABCDE1234F1Z5');
    await page.click('button:has-text("Add contact person")');
    await page.fill('.form-section:has(h3:has-text("Other contact persons")) input >> nth=0', 'Meena Patil');
    await page.click('button:has-text("Save customer")');
    await page.waitForSelector('h1:has-text("Patil Industries")');
    await page.waitForSelector('text=27ABCDE1234F1Z5');
    await page.waitForSelector('text=Meena Patil');
    await page.fill('.composer textarea', 'Sent brochure on WhatsApp');
    await page.click('.composer .row button');
    await page.waitForSelector('.timeline >> text=Sent brochure on WhatsApp');
    await nav('Customers');
    await page.waitForSelector('td:has-text("Company")');

    // catalog: admin creates a component, changes the rate -> rate history gets a second entry
    await nav('Catalog');
    await page.click('button:has-text("New component")');
    await page.fill('.modal label:has-text("Name") input', 'Mono PERC 550W Panel');
    await page.fill('.modal label:has-text("Rate") input', '18000');
    await page.fill('.modal label:has-text("HSN") input', '85414300');
    await page.fill('.modal label:has-text("GST %") input', '12');
    await page.click('.modal button:has-text("Save")');
    await page.waitForSelector('td:has-text("₹18,000.00")');
    await page.click('td button:has-text("Edit")');
    await page.fill('.modal label:has-text("Rate") input', '17500.50');
    await page.click('.modal button:has-text("Save")');
    await page.waitForSelector('td:has-text("₹17,500.50")');
    await page.click('td button:has-text("History")');
    await page.waitForSelector('.modal td:has-text("v2")');
    await page.waitForSelector('.modal td:has-text("v1")');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });

    // dashboard shows the won deal (figures count up, so wait for the final value)
    await page.goto(URL + '/');
    await page.waitForSelector('.headline-2:has-text("Won since 1 April: ₹3,50,000 from 1 system (5 kW)")');
    await page.waitForSelector('.stat:has-text("Revenue won this year") b:has-text("₹3,50,000")');
    await page.waitForSelector('.legend li:has-text("Won") >> text=1');
    await page.waitForSelector('.colchart .col.hot .tip');

    // settings + backup download
    await nav('Settings');
    await page.fill('label:has-text("GSTIN") input', '27ABCDE1234F1Z5');
    await page.check('label:has-text("Show GST fields") input');
    await page.click('button:has-text("Save settings")');
    await page.waitForSelector('text=Saved.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Download full backup")')]);
    assert.match(dl.suggestedFilename(), /^niroha-crm-backup-\d{4}-\d{2}-\d{2}\.json$/);
    await page.waitForSelector('text=Backup downloaded');

    // quotation: build from customer, GST intra-state, issue (freeze + numbering), summary vs detailed print
    await nav('Quotations');
    await page.click('.page-head a:has-text("New quotation")');
    await page.selectOption('label:has-text("Pick an existing customer") select', { label: 'Ramesh Patil (Patil Industries)' });
    await page.selectOption('select:has(option:has-text("Add component"))', { index: 1 });
    await page.click('button:has-text("Add")');
    await page.fill('tbody tr input >> nth=0', '2');
    await page.waitForSelector('.totals-box .grand:has-text("₹39,201.00")');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h1:has-text("Draft quotation")');
    await page.waitForSelector('.watermark');
    await page.click('button:has-text("Issue quotation")'); await page.click('.modal button[data-confirm]');
    await page.waitForSelector('h1:has-text("QT/")');
    assert.match(await page.innerText('.page-head h1'), /QT\/\d{4}-\d{2}\/0001/);
    await page.waitForSelector('.items td:has-text("₹17,500.50")');       // detailed shows rate
    await page.waitForSelector('.totals td:has-text("CGST")');
    await page.waitForSelector('.words:has-text("Thirty Nine Thousand Two Hundred One")');
    // print stylesheet: app chrome hidden; optionally save PDFs for a visual check (E2E_PDF_DIR)
    await page.emulateMedia({ media: 'print' });
    for (const el of await page.locator('nav, .header').all()) assert.equal(await el.isVisible(), false, 'menus and header hidden when printing');
    for (const el of await page.locator('.no-print').all()) assert.equal(await el.isVisible(), false, 'controls hidden when printing');
    if (process.env.E2E_PDF_DIR) await page.pdf({ path: `${process.env.E2E_PDF_DIR}/quote-detailed.pdf`, format: 'A4' });
    await page.emulateMedia({ media: 'screen' });
    await page.click('.seg button:has-text("Summary")');
    await page.waitForSelector('.summary .big:has-text("₹39,201.00")');
    if (process.env.E2E_PDF_DIR) { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: `${process.env.E2E_PDF_DIR}/quote-summary.pdf`, format: 'A4' }); await page.emulateMedia({ media: 'screen' }); }
    assert.equal(await page.locator('.items').count(), 0, 'summary must not list components/rates');
    assert.equal(await page.locator('.page a:has-text("Edit"), .page button:has-text("Edit")').count(), 0, 'issued quotation has no Edit');
    // revision = new draft copy
    await page.click('button:has-text("Create revision")');
    await page.waitForSelector('h1:has-text("Edit draft quotation")');
    // admin override needs a reason
    await page.fill('tbody tr input >> nth=1', '15000');
    await page.waitForSelector('text=Reason for rate override');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('text=Enter a reason for the rate override.');
    // admin-only custom item (not from the catalog)
    await page.click('button:has-text("Custom item")');
    await page.fill('.modal label:has-text("Description") input', 'Net-metering liaison fee');
    await page.fill('.modal label:has-text("Rate") input', '2500');
    await page.click('.modal button:has-text("Add item")');
    await page.waitForSelector('.modal', { state: 'detached' });
    await page.waitForSelector('td:has-text("Net-metering liaison fee") >> text=Custom item, per job');
    assert.equal(await page.locator('h1:has-text("Edit draft quotation")').count(), 1, 'adding a custom item must not submit the quotation');
    await page.fill('label:has-text("Reason for rate override") input', 'Festival offer');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h1:has-text("Draft quotation")');
    await page.waitForSelector('text=revision 2');

    // board: drag a card to another column, Move dialog for Lost, archive + restore (admin)
    await nav('Leads');
    await page.click('.page-head a:has-text("New lead")');
    await page.fill('label:has-text("Contact name") input', 'Drag Test');
    await page.fill('label:has-text("Phone") input', '9811111111');
    await page.click('button:has-text("Save lead")');
    await page.waitForSelector('h1:has-text("Drag Test")');
    await nav('Leads');
    await page.waitForSelector('.lane:has(.lane-head:has-text("New Lead")) .deal:has-text("Drag Test")');
    await page.dragAndDrop('.deal:has-text("Drag Test")', '.lane:has(.lane-head:has-text("Contacted"))');
    await page.waitForSelector('.toast:has-text("Drag Test moved to Contacted")');
    await page.waitForSelector('.lane:has(.lane-head:has-text("Contacted")) .deal:has-text("Drag Test")');
    await page.click('.deal:has-text("Drag Test") button:has-text("Move")');
    await page.selectOption('.modal select', 'lost');
    await page.fill('.modal label:has-text("Why was it lost") input', 'Went elsewhere');
    await page.click('.modal button:has-text("Move to Lost")');
    await page.waitForSelector('.lane:has(.lane-head:has-text("Lost")) .deal:has-text("Drag Test")');
    await page.click('.deal:has-text("Drag Test") .deal-main');
    await page.click('button:has-text("Archive")'); await page.click('.modal button[data-confirm]');
    await page.waitForSelector('.toast:has-text("Lead archived")');
    await nav('Leads');
    await page.waitForSelector('.deal:has-text("Ramesh Patil")');
    assert.equal(await page.locator('.deal:has-text("Drag Test")').count(), 0, 'archived lead is hidden from the board');
    await page.click('button.chip-toggle:has-text("Archived")');
    await page.waitForSelector('.deal:has-text("Drag Test") .tag:has-text("Archived")');
    await page.click('.deal:has-text("Drag Test") .deal-main');
    await page.click('button:has-text("Restore")');
    await page.waitForSelector('.toast:has-text("Lead restored")');

    // user management: add staff, then confirm staff is blocked from the admin screens
    await nav('Users');
    await page.fill('label:has-text("Full name") input', 'Sanjay Staff');
    await page.fill('form[aria-label="Add user"] label:has-text("Email") input', 'staff@niroha.test');
    await page.fill('label:has-text("Temporary password") input', 'staffpass1');
    await page.click('form[aria-label="Add user"] button');
    await page.waitForSelector('text=staff@niroha.test');
    await page.click('button[aria-label="Sign out"]');
    await login('staff@niroha.test', 'staffpass1', 'Sanjay Staff');
    assert.equal(await page.locator('.nav a:has-text("Users")').count(), 0, 'staff must not see Users link');
    assert.equal(await page.locator('.nav a:has-text("Settings")').count(), 0, 'staff must not see Settings link');
    await nav('Leads');
    await page.waitForSelector('.deal:has-text("Ramesh Patil")');
    // staff: can draft+issue a quotation, cannot change a rate, cannot edit/issue someone else's override draft
    await nav('Quotations');
    await page.click('.page-head a:has-text("New quotation")');
    await page.selectOption('label:has-text("Pick an existing customer") select', { index: 1 });
    await page.selectOption('select:has(option:has-text("Add component"))', { index: 1 });
    await page.click('button:has-text("Add")');
    assert.equal(await page.locator('tbody tr input >> nth=1').isDisabled(), true, 'staff cannot edit rates');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h1:has-text("Draft quotation")');
    await page.click('button:has-text("Issue quotation")'); await page.click('.modal button[data-confirm]');
    await page.waitForSelector('h1:has-text("QT/")');
    assert.match(await page.innerText('.page-head h1'), /0002/);   // gapless numbering continues
    // staff: duplicate phone warning, then a quotation issued from that lead moves it to Quotation Sent
    await nav('Leads');
    await page.click('.page-head a:has-text("New lead")');
    await page.fill('label:has-text("Contact name") input', 'Kiran More');
    await page.fill('label:has-text("Phone") input', '9820000000');
    await page.waitForSelector('#dupe-note:has-text("Ramesh Patil")');
    await page.click('button:has-text("Save lead")');
    await page.waitForSelector('h1:has-text("Kiran More")');
    await page.click('.page-head a:has-text("Create quotation")');
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'Kiran More'));
    await page.selectOption('select:has(option:has-text("Add component"))', { index: 1 });
    await page.click('button:has-text("Add")');
    await page.click('button:has-text("Save draft")');
    await page.waitForSelector('h1:has-text("Draft quotation")');
    await page.click('button:has-text("Issue quotation")'); await page.click('.modal button[data-confirm]');
    await page.waitForSelector('h1:has-text("QT/")');
    await page.waitForSelector('.toast:has-text("issued")');
    assert.match(await page.getAttribute('a:has-text("Send on WhatsApp")', 'href'), /^https:\/\/wa\.me\/919820000000\?text=/);
    await page.click('.toolbar a:has-text("Lead")');
    await page.waitForSelector('.step.current:has-text("Quotation Sent")');
    await page.waitForSelector('.timeline li:has-text("Stage changed"):has-text("Quotation Sent")');
    await nav('Quotations');
    await page.click('tr:has(.tag.draft) a');                           // admin's override draft
    await page.waitForSelector('text=only an admin can edit or issue it');
    assert.equal(await page.locator('button:has-text("Issue quotation")').count(), 0, 'override draft is admin-only to issue');
    assert.equal(await page.locator('.page a:has-text("Edit")').count(), 0, 'staff cannot edit the admin draft');

    // staff: assigned to me by default, My leads filter, header search, CSV export, change own password
    await nav('Leads');
    await page.click('.deal:has-text("Kiran More") .deal-main');
    await page.waitForSelector('select[aria-label="Assigned to"] option:has-text("Sanjay Staff")', { state: 'attached' });
    assert.match(await page.locator('select[aria-label="Assigned to"]').evaluate((el) => el.selectedOptions[0].textContent), /Sanjay Staff \(you\)/);
    await nav('Leads');
    await page.click('button.chip-toggle:has-text("My leads")');
    await page.waitForSelector('.deal:has-text("Kiran More")');
    assert.equal(await page.locator('.deal:has-text("Ramesh Patil")').count(), 0, 'My leads hides other people\'s leads');
    await page.click('button.chip-toggle:has-text("My leads")');
    await page.fill('.header input[role], .header-search input', 'ram');
    await page.press('.header-search input', 'Enter');
    await page.waitForSelector('h2:has-text("Leads") >> xpath=..');
    await page.waitForSelector('.rows a:has-text("Ramesh Patil")');
    await page.fill('.header-search input', 'QT/');
    await page.press('.header-search input', 'Enter');
    await page.waitForSelector('#sr-q');
    await nav('Leads');
    const [csv] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Export CSV")')]);
    assert.match(csv.suggestedFilename(), /^niroha-leads-\d{4}-\d{2}-\d{2}\.csv$/);
    const text = require('node:fs').readFileSync(await csv.path(), 'utf8');
    assert.ok(text.startsWith('\uFEFFName,Phone,Email'), 'CSV has header + BOM for Excel');
    assert.ok(text.includes('Kiran More') && text.includes('Ramesh Patil'), 'CSV has the leads');
    // change own password, then sign in with it
    await page.click('.avatar-btn');
    await page.fill('.modal label:has-text("Current password") input', 'staffpass1');
    await page.fill('.modal label:has-text("New password") input >> nth=0', 'newstaffpass2');
    await page.fill('.modal label:has-text("New password again") input', 'newstaffpass2');
    await page.click('.modal button:has-text("Change password")');
    await page.waitForSelector('.toast:has-text("Password changed")');
    await page.click('button[aria-label="Sign out"]');
    await login('staff@niroha.test', 'newstaffpass2', 'Sanjay Staff');

    assert.deepEqual(errors, [], 'no uncaught page errors');
    await browser.close();
    console.log('E2E SMOKE OK');
  } finally { stopServer(); }
})().catch((e) => { (globalThis.__page ? globalThis.__page.innerText('body').then((t) => console.error('BODY:', t.slice(0,500))) : Promise.resolve()).finally(() => { console.error(String(e).slice(0,300)); stopServer(); process.exit(1); }); });
