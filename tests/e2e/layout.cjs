// Layout audit: on phones (360, 390 px) and laptops (1280, 1366 px), every visible button, link, field and tab
// must be fully on screen (no sideways scrolling), not covered by anything, and at least 44x44 px on phones.
// Run with: npm run test:layout   (exits 1 and lists the controls if anything fails)
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const PROJECT = 'niroha-crm-test';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const URL = 'http://127.0.0.1:4174';
const DAY = 86400000, now = Date.now();
const d = (days, h = 11) => { const x = new Date(now + days * DAY); x.setHours(h, 0, 0, 0); return x; };
const P = (r) => Math.round(r * 100);

function val(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(val) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } };
}
async function put(path, obj) {
  const r = await fetch(`${FS}/${path}`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, val(x)])) }) });
  if (!r.ok) throw new Error(`seed ${path}: ${await r.text()}`);
}
async function signUp(email, password) {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
  return (await r.json()).localId;
}

async function seed() {
  const A = await signUp('asha@niroha.example', 'secret123');
  const S = await signUp('sanjay@niroha.example', 'secret123');
  const R = await signUp('rohit@niroha.example', 'secret123');
  const u = (email, displayName, role, active = true) => ({ email, displayName, role, active, createdAt: d(-60), createdBy: 'bootstrap' });
  await put(`users/${A}`, u('asha@niroha.example', 'Asha Kulkarni', 'admin'));
  await put(`users/${S}`, u('sanjay@niroha.example', 'Sanjay Pawar', 'staff'));
  await put(`users/${R}`, u('rohit@niroha.example', 'Rohit Sawant', 'staff', false));
  await put('settings/company', {
    name: 'Niroha Solar Solutions', address: 'Office 12, Sector 15, CBD Belapur, Navi Mumbai 400614', phone: '+91 98200 00000',
    email: 'sales@niroha.example', gstin: '27AAATN1234F1Z5', pan: 'AAATN1234F', bankName: 'State Bank of India',
    bankAccount: '30000000001', bankIfsc: 'SBIN0001234', gstEnabled: true,
    terms: '1. 50% advance with order, 40% on material delivery, 10% after commissioning.\n2. Net-metering approval timelines depend on MSEDCL.\n3. Panel warranty as per manufacturer; workmanship warranty 5 years.\n4. Prices valid for 15 days.',
  });
  const comps = [
    ['panel', 'Mono PERC 550 Wp Solar Panel', 'Solar panel', 'nos', 14500, '85414300', 5],
    ['inverter', 'On-grid Inverter 5 kW', 'Inverter', 'nos', 62000, '85044090', 5],
    ['structure', 'Hot-dip GI Mounting Structure', 'Mounting structure', 'kW', 6500, '73089090', 18],
    ['dccable', 'DC Cable 4 sq mm (solar grade)', 'Cabling & BOS', 'm', 95, '85444999', 18],
    ['accable', 'AC Cable 6 sq mm', 'Cabling & BOS', 'm', 140, '85444999', 18],
    ['dbbox', 'ACDB + DCDB set', 'Cabling & BOS', 'set', 9500, '85371000', 18],
    ['earthing', 'Earthing kit with lightning arrestor', 'Earthing & lightning arrestor', 'set', 7800, '85354010', 18],
    ['netmeter', 'Net-metering application and liaison', 'Meter & net-metering', 'job', 12000, '998599', 18],
    ['install', 'Installation and commissioning', 'Labour & installation', 'kW', 4000, '995461', 18],
    ['transport', 'Transport to site', 'Transport', 'job', 3500, '996511', 18],
  ];
  for (const [id, name, category, unit, rate, hsn, gstRate] of comps) {
    const rev = id === 'panel' ? 2 : 1;
    await put(`components/comp-${id}`, { name, nameLower: name.toLowerCase(), category, unit, rate: P(rate), hsn, gstRate, active: true, rev, createdAt: d(-50), updatedAt: d(-5) });
    await put(`components/comp-${id}/rateHistory/1`, { rate: P(id === 'panel' ? 15200 : rate), rev: 1, changedBy: A, changedAt: d(-50) });
    if (rev === 2) await put(`components/comp-${id}/rateHistory/2`, { rate: P(rate), rev: 2, changedBy: A, changedAt: d(-5) });
  }
  await put('components/comp-poly', { name: 'Poly 335 Wp Panel (discontinued)', nameLower: 'poly 335 wp panel (discontinued)', category: 'Solar panel', unit: 'nos', rate: P(9800), hsn: '85414300', gstRate: 5, active: false, rev: 1, createdAt: d(-200), updatedAt: d(-90) });

  const cust = (type, name, phone, extra) => ({ type, name, nameLower: name.toLowerCase(), phone, createdBy: S, createdAt: d(-30), updatedAt: d(-3), ...extra });
  await put('customers/cust-ramesh', cust('individual', 'Ramesh Patil', '9820011111', { city: 'CBD Belapur', address: 'B-204, Sea Breeze CHS, Sector 11', email: 'ramesh.p@example.com' }));
  await put('customers/cust-sunita', cust('individual', 'Sunita Deshmukh', '9820022222', { city: 'Kharghar', address: 'Row House 7, Sector 20', pincode: '410210' }));
  await put('customers/cust-shah', cust('company', 'Vikram Shah', '9820033333', { companyName: 'Shah Packaging Pvt Ltd', city: 'Turbhe MIDC', address: 'Plot D-45, TTC Industrial Area', gstin: '27AAACS1234K1Z9', pan: 'AAACS1234K',
    contacts: [{ name: 'Neha Iyer', designation: 'Accounts Head', phone: '9820044444', email: 'accounts@shahpack.example' }, { name: 'Prakash Jadhav', designation: 'Plant Manager', phone: '9820055555' }] }));
  await put('customers/cust-gv', cust('company', 'Mr. S. Kulkarni', '9820066666', { companyName: 'Green Valley CHS', city: 'Nerul', address: 'Sector 19A, Nerul West' }));

  const lead = (id, name, phone, stage, kw, source, extra = {}) => put(`leads/${id}`, {
    name, nameLower: name.toLowerCase(), phone, customerType: extra.companyName ? 'company' : 'individual', stage, systemSizeKw: kw, source,
    createdBy: S, createdAt: d(-25), updatedAt: d(extra.upd ?? -1), stageUpdatedAt: d(-2), ...extra, ...(extra.upd !== undefined ? {} : {}) });
  const clean = (o) => { delete o.upd; return o; };
  const L = async (id, name, phone, stage, kw, source, extra = {}) => { const upd = extra.upd ?? -1; delete extra.upd;
    await put(`leads/${id}`, { name, nameLower: name.toLowerCase(), phone, customerType: extra.companyName ? 'company' : 'individual', stage, systemSizeKw: kw, source, createdBy: S, createdAt: d(-25), updatedAt: d(upd), ...extra }); };
  void lead; void clean;
  await L('lead-anil', 'Anil Joshi', '9819000001', 'new_lead', 3, 'Website', { nextFollowUpAt: d(1, 10), nextFollowUpNote: 'Call back after 6 pm', city: 'Vashi', upd: 0 });
  await L('lead-priya', 'Priya Nair', '9819000002', 'new_lead', 5, 'Referral', { city: 'Seawoods' });
  await L('lead-mahesh', 'Mahesh Gawde', '9819000003', 'contacted', 4, 'Phone enquiry', { nextFollowUpAt: d(-1, 15), nextFollowUpNote: 'Send brochure and subsidy details', city: 'Airoli' });
  await L('lead-kavita', 'Kavita Rao', '9819000004', 'contacted', 7, 'Social media', { city: 'Panvel', upd: -3 });
  await L('lead-gv', 'Mr. S. Kulkarni', '9820066666', 'site_visit', 25, 'Channel partner', { companyName: 'Green Valley CHS', customerId: 'cust-gv', city: 'Nerul', nextFollowUpAt: d(2, 11), nextFollowUpNote: 'Committee meeting' });
  await L('lead-sunita', 'Sunita Deshmukh', '9820022222', 'quotation_sent', 5.5, 'Walk-in', { customerId: 'cust-sunita', city: 'Kharghar' });
  await L('lead-shah', 'Vikram Shah', '9820033333', 'negotiation', 50, 'Referral', { companyName: 'Shah Packaging Pvt Ltd', customerId: 'cust-shah', city: 'Turbhe MIDC', email: 'vikram@shahpack.example',
    address: 'Plot D-45, TTC Industrial Area', notes: 'Wants rooftop on two sheds. Decision by MD after board meeting. Price-sensitive on structure.', nextFollowUpAt: d(0, 17), nextFollowUpNote: 'Revised offer with 5% discount', lastStageChangeId: 'ev-shah-4', upd: 0 });
  await L('lead-ramesh', 'Ramesh Patil', '9820011111', 'won', 5, 'Website', { customerId: 'cust-ramesh', wonValue: P(310000), wonAt: d(-2), city: 'CBD Belapur', upd: -2 });
  await L('lead-deepak', 'Deepak More', '9819000009', 'won', 3, 'Referral', { wonValue: P(195000), wonAt: d(-40), city: 'Ulwe', upd: -40 });
  await L('lead-farhan', 'Farhan Shaikh', '9819000010', 'lost', 4, 'Website', { lostReason: 'Went with a cheaper vendor', city: 'Kamothe', upd: -10 });

  const ev = (id, o) => put(`interactions/${id}`, { leadId: 'lead-shah', createdBy: S, ...o });
  await ev('ev-shah-0', { type: 'note', body: 'Lead created', createdAt: d(-25, 10) });
  await ev('ev-shah-1', { type: 'call', body: 'Introductory call with Vikram. Monthly bill approx Rs 4.2 lakh. Interested in 50 kW.', createdAt: d(-24, 12) });
  await ev('ev-shah-2', { type: 'stage_change', fromStage: 'new_lead', toStage: 'contacted', body: '', createdAt: d(-24, 12) });
  await ev('ev-shah-3', { type: 'site_visit', visitAt: d(-18, 11), outcome: 'Two sheds, 1,100 sq m usable, no shadow', body: 'Met plant manager Prakash. Roof is GI sheet, needs mini-rail structure.', createdAt: d(-18, 16) });
  await ev('ev-shah-3b', { type: 'stage_change', fromStage: 'contacted', toStage: 'site_visit', body: 'Site survey done', createdAt: d(-18, 16) });
  await ev('ev-shah-4', { type: 'stage_change', fromStage: 'site_visit', toStage: 'negotiation', body: 'Offer shared, MD asked for better price on structure', createdBy: A, createdAt: d(-6, 15) });
  await ev('ev-shah-5', { type: 'whatsapp', body: 'Shared reference installation photos of 40 kW plant at Mahape.', createdAt: d(-3, 18) });
  await ev('ev-shah-6', { type: 'email', customerId: 'cust-shah', body: 'Sent company profile and GST details to Neha (accounts).', createdAt: d(-2, 11) });
  return { A, S };
}

let stopServer = () => {};
let failed = false;
(async () => {
  const server = spawn('node_modules/.bin/vite', ['preview', '--port', '4174', '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  stopServer = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ } };
  try {
    await seed();
    let up = false;
    for (let i = 0; i < 150 && !up; i++) {
      try { const r = await fetch(URL); up = r.ok && (await r.text()).includes('id="root"'); } catch { /* not yet */ }
      if (!up) await new Promise((r) => setTimeout(r, 200));
    }
    const browser = await chromium.launch();
    const VIEWS = [['laptop-1366', { width: 1366, height: 768 }, false], ['laptop-1280', { width: 1280, height: 720 }, false],
      ['phone-390', { width: 390, height: 844 }, true], ['phone-360', { width: 360, height: 740 }, true]];
    const tapFails = [];
    const PAGES = [
      ['dashboard', '/', '.headline'], ['leads board', '/leads', '.board, .lane, [data-view]'], ['lead detail', '/leads/lead-shah', '.timeline'],
      ['new lead', '/leads/new', 'form'], ['customers', '/customers', '.tabs'], ['customer detail', '/customers/cust-shah', '.timeline'],
      ['customer edit', '/customers/cust-shah/edit', 'form'], ['catalog', '/catalog', 'h1'], ['quotations', '/quotations', '.tabs'],
      ['quotation builder', '/quotations/new?customerId=cust-sunita', 'button:has-text("Save draft")'], ['quotation view', null, '.sheet'],
      ['users', '/users', 'h1'], ['settings', '/settings', 'form'],
      ['lead won form', '/leads/lead-shah', '.timeline', null, async (pg) => { await pg.selectOption('form[aria-label="Move stage"] select', 'won'); }],
      ['catalog edit dialog', '/catalog', 'h1', '.modal', async (pg) => { await pg.click('button:has-text("New component")'); await pg.waitForSelector('.modal'); }],
      ['rate history dialog', '/catalog', 'h1', '.modal', async (pg) => { await pg.click('td button:has-text("History")'); await pg.waitForSelector('.modal td'); }],
      ['custom item dialog', '/quotations/new?customerId=cust-sunita', 'button:has-text("Save draft")', '.modal', async (pg) => { await pg.click('button:has-text("Custom item")'); await pg.waitForSelector('.modal'); }],
      ['confirm dialog', '/leads/lead-shah', '.timeline', '.modal', async (pg) => { await pg.click('button:has-text("Archive")'); await pg.waitForSelector('.modal'); }],
      ['search results', '/search?q=ra', 'h1'],
      ['move-stage dialog', '/leads', '.lane', '.modal', async (pg, phone) => { if (phone) await pg.click('.lane-picker button:has-text("Negotiation")'); await pg.click('.deal button:has-text("Move") >> visible=true'); await pg.waitForSelector('.modal'); }],
      ['account dialog', '/', '.headline', '.modal', async (pg, phone) => { if (phone) { await pg.click('button[aria-label="Open menu"]'); await pg.click('.who-btn'); } else await pg.click('.avatar-btn'); await pg.waitForSelector('.modal'); }],
      ['phone menu open', '/', '.headline', '.sidebar', async (pg, phone) => { if (!phone) return 'skip'; await pg.click('button[aria-label="Open menu"]'); await pg.waitForTimeout(400); }],
    ];
    const report = [];
    let quoteUrl = null;
    for (const [vname, vp, isPhone] of VIEWS) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: isPhone, isMobile: isPhone });
      const page = await ctx.newPage();
      page.on('dialog', (x) => x.accept());
      await page.goto(URL); await page.waitForSelector('button:has-text("Sign in")');
      report.push([vname, 'sign in', await page.evaluate(([isPhone]) => {
        const out = { cut: [], small: [], covered: [], pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        for (const el of document.querySelectorAll('button, input')) { const r = el.getBoundingClientRect();
          if (r.right > innerWidth + 1 || r.left < -1) out.cut.push(el.textContent || el.type);
          if (isPhone && (r.height < 43.5 || r.width < 43.5)) out.small.push((el.textContent || el.type) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
        return out; }, [isPhone])]);
      await page.fill('input[type=email]', 'asha@niroha.example'); await page.fill('input[type=password]', 'secret123');
      await page.click('button:has-text("Sign in")'); await page.waitForSelector('.headline');
      if (!quoteUrl) { // make one issued quotation to audit the view page
        await page.goto(URL + '/quotations/new?customerId=cust-sunita'); await page.waitForSelector('button:has-text("Save draft")');
        for (const id of ['comp-panel', 'comp-inverter', 'comp-structure']) { await page.selectOption('select:has(option:has-text("Add component"))', id); await page.click('button:has-text("Add")'); }
        await page.click('button:has-text("Save draft")'); await page.waitForSelector('button:has-text("Issue quotation")');
        await page.click('button:has-text("Issue quotation")'); await page.click('.modal button[data-confirm]'); await page.waitForSelector('h1:has-text("QT/")');
        quoteUrl = page.url().replace(URL, '');
      }
      for (const [pname, path, wait, scope, prep] of PAGES) {
        await page.goto(URL + (path ?? quoteUrl)); await page.waitForSelector(wait); await page.waitForTimeout(1100);
        if (prep && (await prep(page, isPhone)) === 'skip') continue;
        if (pname === 'quotation builder') for (const id of ['comp-panel', 'comp-inverter']) {
          await page.selectOption('select:has(option:has-text("Add component"))', id);
          try { await page.click('button:has-text("Add")', { timeout: 3000 }); } catch { tapFails.push(vname + ': quotation builder "Add" button could not be tapped'); break; }
        }
        const res = await page.evaluate(([isPhone, scope]) => {
          const W = window.innerWidth, out = { cut: [], small: [], covered: [], pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
          const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[aria-hidden="true"], .sr-only, .sheet'); };
          const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.name || el.type || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
          const root = scope ? document.querySelector(scope) : document;
          const els = [...root.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=tab]')].filter(visible);
          for (const el of els) {
            // clipped by viewport or by a scrolling/hidden-overflow ancestor
            let r = el.getBoundingClientRect(); let clipped = r.left < -1 || r.right > W + 1;
            for (let p = el.parentElement; p && !clipped; p = p.parentElement) {
              const cs = getComputedStyle(p);
              if (/(auto|scroll|hidden)/.test(cs.overflowX)) { const pr = p.getBoundingClientRect(); if (r.left < pr.left - 1 || r.right > pr.right + 1) clipped = true; }
            }
            if (clipped) out.cut.push(label(el));
            if (isPhone) {
              const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, dd, .tl-body');
              if (!inline && el.type !== 'checkbox' && (r.height < 43.5 || r.width < 43.5)) out.small.push(label(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
            }
            el.scrollIntoView({ block: 'center', inline: 'nearest' }); r = el.getBoundingClientRect();
            const cx = Math.min(Math.max(r.left + r.width / 2, 1), W - 1), cy = r.top + r.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            if (hit && !el.contains(hit) && !hit.contains(el) && !(el.labels && [...el.labels].some((l) => l.contains(hit)))) out.covered.push(label(el) + ' under ' + (hit.className || hit.tagName));
          }
          return out;
        }, [isPhone, scope]);
        report.push([vname, pname, res]);
      }
      await ctx.close();
    }
    for (const f of tapFails) { failed = true; console.log('TAPFAIL ' + f); }
    for (const [v, p, r] of report) {
      const n = r.cut.length + r.small.length + r.covered.length + (r.pageOverflow > 1 ? 1 : 0);
      if (n) failed = true;
      console.log((n ? 'ISSUES ' : 'ok     ') + v.padEnd(12) + p.padEnd(19) + (r.pageOverflow > 1 ? ' page-overflow=' + r.pageOverflow : ''));
      if (r.cut.length) console.log('    cut off (' + r.cut.length + '): ' + [...new Set(r.cut)].slice(0, 8).join(' | '));
      if (r.small.length) console.log('    small (' + r.small.length + '): ' + [...new Set(r.small)].slice(0, 8).join(' | '));
      if (r.covered.length) console.log('    covered (' + r.covered.length + '): ' + [...new Set(r.covered)].slice(0, 6).join(' | '));
    }
    await browser.close();
  } finally { stopServer(); }
  if (failed) { console.log('LAYOUT AUDIT FAILED'); process.exit(1); }
  console.log('LAYOUT AUDIT OK');
})().catch((e) => { console.error(e); stopServer(); process.exit(1); });
