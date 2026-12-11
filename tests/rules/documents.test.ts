import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { as, makeEnv, seed, seedUsers, totals } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await makeEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); await seedUsers(env); });

const FY = '2026-27';
const line = { componentId: 'P1', name: 'Panel', qty: 10, catalogRate: 1800000, rate: 1800000, rateSource: 'catalog', amount: 18000000 };
const gstOff = { enabled: false, mode: 'intra' };

const draft = (uid: string, over: Record<string, unknown> = {}) => ({
  status: 'draft', revision: 1, customerSnapshot: { name: 'Asha' }, formula: { id: 'std_v1', version: 1 },
  variables: { kw: 5 }, lines: [line], totals: totals(), gst: gstOff, hasOverride: false,
  pricedAt: new Date(), createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
/** Fixture written with rules disabled. */
const seedQuote = (id: string, over: Record<string, unknown> = {}) =>
  seed(env, `quotations/${id}`, { ...draft('staff1'), createdAt: new Date(), updatedAt: new Date(), ...over });

const issuePatch = (uid: string, seq: number, over = {}) => ({
  status: 'issued', number: `QT/${FY}/${String(seq).padStart(4, '0')}`, seq, fy: FY,
  issuedAt: serverTimestamp(), issuedBy: uid, updatedAt: serverTimestamp(), ...over,
});
/** Issue quotation `id` and bump the counter, as the app would, in one batch. */
function issue(uid: string, id: string, seq: number, over = {}, counterValue = seq) {
  const db = as(env, uid);
  const b = writeBatch(db);
  b.update(doc(db, `quotations/${id}`), issuePatch(uid, seq, over));
  b.set(doc(db, `counters/quotation-${FY}`), { value: counterValue });
  return b.commit();
}

describe('quotation drafts', () => {
  it('staff can create a draft without overrides; admin can with a reason', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'staff1'), 'quotations/Q1'), draft('staff1')));
    await assertSucceeds(setDoc(doc(as(env, 'admin1'), 'quotations/Q2'),
      draft('admin1', { hasOverride: true, overrideReason: 'Festival discount' })));
  });
  it('staff cannot create a quotation with a rate override', async () => {
    await assertFails(setDoc(doc(as(env, 'staff1'), 'quotations/Q1'),
      draft('staff1', { hasOverride: true, overrideReason: 'sneaky' })));
  });
  it('override requires a reason', async () => {
    await assertFails(setDoc(doc(as(env, 'admin1'), 'quotations/Q1'), draft('admin1', { hasOverride: true })));
  });
  it('rejects a pre-assigned number, non-draft status, spoofed author', async () => {
    const db = as(env, 'staff1');
    await assertFails(setDoc(doc(db, 'quotations/Q1'), draft('staff1', { number: `QT/${FY}/0001`, seq: 1, fy: FY })));
    await assertFails(setDoc(doc(db, 'quotations/Q2'), draft('staff1', { status: 'issued' })));
    await assertFails(setDoc(doc(db, 'quotations/Q3'), draft('staff2')));
  });
  it('totals arithmetic and GST consistency are enforced', async () => {
    const db = as(env, 'staff1');
    await assertFails(setDoc(doc(db, 'quotations/Q1'), draft('staff1', { totals: totals({ grandTotal: 1 }) })));
    await assertFails(setDoc(doc(db, 'quotations/Q2'), draft('staff1', { totals: totals({ taxable: 5 }) })));
    // GST off but tax present
    await assertFails(setDoc(doc(db, 'quotations/Q3'), draft('staff1', { totals: totals({ cgst: 100, grandTotal: 100100 }) })));
    // intra-state must not carry IGST
    await assertFails(setDoc(doc(db, 'quotations/Q4'), draft('staff1', {
      gst: { enabled: true, mode: 'intra' }, totals: totals({ igst: 100, grandTotal: 100100 }) })));
    // valid GST intra
    await assertSucceeds(setDoc(doc(db, 'quotations/Q5'), draft('staff1', {
      gst: { enabled: true, mode: 'intra' }, totals: totals({ cgst: 3000, sgst: 3000, grandTotal: 106000 }) })));
    // valid GST inter
    await assertSucceeds(setDoc(doc(db, 'quotations/Q6'), draft('staff1', {
      gst: { enabled: true, mode: 'inter' }, totals: totals({ igst: 6000, grandTotal: 106000 }) })));
  });
  it('drafts: owner or admin may edit; other staff may not; override drafts are admin-only', async () => {
    await seedQuote('Q1');
    await assertSucceeds(updateDoc(doc(as(env, 'staff1'), 'quotations/Q1'), { notes: 'x', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(env, 'staff2'), 'quotations/Q1'), { notes: 'y', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'quotations/Q1'), { notes: 'z', updatedAt: serverTimestamp() }));
    await seedQuote('Q2', { hasOverride: true, overrideReason: 'deal' });
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'quotations/Q2'), { notes: 'hmm', updatedAt: serverTimestamp() }));
  });
  it('staff cannot strip/introduce an override on their own draft', async () => {
    await seedQuote('Q1');
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'quotations/Q1'),
      { hasOverride: true, overrideReason: 'x', updatedAt: serverTimestamp() }));
  });
  it('only admin deletes, and only drafts', async () => {
    await seedQuote('Q1');
    await assertFails(deleteDoc(doc(as(env, 'staff1'), 'quotations/Q1')));
    await assertSucceeds(deleteDoc(doc(as(env, 'admin1'), 'quotations/Q1')));
    await seedQuote('Q2', { status: 'issued', number: `QT/${FY}/0001`, seq: 1, fy: FY });
    await assertFails(deleteDoc(doc(as(env, 'admin1'), 'quotations/Q2')));
  });
});

describe('issuing = freezing + gapless numbering', () => {
  it('first quotation of the FY issues as #1 with counter created at 1', async () => {
    await seedQuote('Q1');
    await assertSucceeds(issue('staff1', 'Q1', 1));
  });
  it('next number must be exactly counter+1', async () => {
    await seed(env, `counters/quotation-${FY}`, { value: 7 });
    await seedQuote('Q1');
    await assertFails(issue('staff1', 'Q1', 9, {}, 9)); // skipping
    await assertFails(issue('staff1', 'Q1', 7, {}, 7)); // reuse
    await assertSucceeds(issue('staff1', 'Q1', 8, {}, 8));
  });
  it('without a counter bump in the same batch, issuing fails', async () => {
    await seedQuote('Q1');
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'quotations/Q1'), issuePatch('staff1', 1)));
  });
  it('two people racing for the same number: second fails', async () => {
    await seedQuote('Q1'); await seedQuote('Q2');
    await assertSucceeds(issue('staff1', 'Q1', 1));
    await assertFails(issue('staff1', 'Q2', 1)); // counter already 1
  });
  it('counter cannot be set arbitrarily or rewound', async () => {
    await seed(env, `counters/quotation-${FY}`, { value: 3 });
    await assertFails(setDoc(doc(as(env, 'staff1'), `counters/quotation-${FY}`), { value: 10 }));
    await assertFails(setDoc(doc(as(env, 'staff1'), `counters/quotation-${FY}`), { value: 1 }));
    await assertSucceeds(setDoc(doc(as(env, 'staff1'), `counters/quotation-${FY}`), { value: 4 }));
    await assertFails(setDoc(doc(as(env, 'staff1'), 'counters/junk'), { value: 1 }));
  });
  it('issuing from a lead can move the lead to Quotation Sent in the same batch (with its history entry)', async () => {
    await seedQuote('Q1', { leadId: 'L1' });
    await seed(env, 'leads/L1', { name: 'Asha', nameLower: 'asha', phone: '9000000000', customerType: 'individual', stage: 'site_visit',
      createdBy: 'staff1', createdAt: new Date(), updatedAt: new Date() });
    const db = as(env, 'staff1');
    const ok = writeBatch(db);
    ok.set(doc(db, `counters/quotation-${FY}`), { value: 1 });
    ok.update(doc(db, 'quotations/Q1'), issuePatch('staff1', 1));
    ok.set(doc(db, 'interactions/EV1'), { type: 'stage_change', leadId: 'L1', fromStage: 'site_visit', toStage: 'quotation_sent', body: 'Quotation issued', createdBy: 'staff1', createdAt: serverTimestamp() });
    ok.update(doc(db, 'leads/L1'), { stage: 'quotation_sent', lastStageChangeId: 'EV1', stageUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await assertSucceeds(ok.commit());
  });
  it('the lead move is still refused without the history entry', async () => {
    await seedQuote('Q1', { leadId: 'L1' });
    await seed(env, 'leads/L1', { name: 'Asha', nameLower: 'asha', phone: '9000000000', customerType: 'individual', stage: 'site_visit',
      createdBy: 'staff1', createdAt: new Date(), updatedAt: new Date() });
    const db = as(env, 'staff1');
    const bad = writeBatch(db);
    bad.set(doc(db, `counters/quotation-${FY}`), { value: 1 });
    bad.update(doc(db, 'quotations/Q1'), issuePatch('staff1', 1));
    bad.update(doc(db, 'leads/L1'), { stage: 'quotation_sent', lastStageChangeId: 'missing', updatedAt: serverTimestamp() });
    await assertFails(bad.commit());
  });
  it('content cannot be changed while issuing', async () => {
    await seedQuote('Q1');
    await assertFails(issue('staff1', 'Q1', 1, { totals: totals({ subtotal: 1, taxable: 1, grandTotal: 1 }) }));
    await seedQuote('Q2');
    await assertFails(issue('staff1', 'Q2', 1, { lines: [{ ...line, rate: 1 }] }));
  });
  it('other staff cannot issue someone else\'s draft; override drafts need admin', async () => {
    await seedQuote('Q1');
    await assertFails(issue('staff2', 'Q1', 1));
    await seedQuote('Q2', { hasOverride: true, overrideReason: 'deal' });
    await assertFails(issue('staff1', 'Q2', 1));
    await assertSucceeds(issue('admin1', 'Q2', 1));
  });
  it('bad number format is rejected', async () => {
    await seedQuote('Q1');
    await assertFails(issue('staff1', 'Q1', 1, { number: 'Q-1' }));
  });

  describe('after issue the quotation is frozen', () => {
    const issued = { status: 'issued', number: `QT/${FY}/0001`, seq: 1, fy: FY, issuedAt: new Date(), issuedBy: 'staff1' };
    it('rates, lines, totals, variables, customer cannot be edited by anyone, including admin', async () => {
      await seedQuote('Q1', issued);
      for (const uid of ['staff1', 'admin1']) {
        const db = as(env, uid);
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { lines: [{ ...line, rate: 1 }], updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { totals: totals({ grandTotal: 1, subtotal: 1, taxable: 1 }), updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { variables: { kw: 99 }, updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { number: 'QT/2026-27/0099', updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { customerSnapshot: { name: 'Other' }, updatedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(db, 'quotations/Q1'), { notes: 'late edit', updatedAt: serverTimestamp() }));
      }
    });
    it('cannot smuggle content changes into a legitimate status move', async () => {
      await seedQuote('Q1', issued);
      const st = { status: 'accepted', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() };
      await assertFails(updateDoc(doc(as(env, 'admin1'), 'quotations/Q1'), { ...st, lines: [{ ...line, rate: 1 }] }));
      await assertFails(updateDoc(doc(as(env, 'staff1'), 'quotations/Q1'), { ...st, totals: totals({ subtotal: 1, taxable: 1, grandTotal: 1 }) }));
    });
    it('cannot revert to draft', async () => {
      await seedQuote('Q1', issued);
      await assertFails(updateDoc(doc(as(env, 'admin1'), 'quotations/Q1'), { status: 'draft', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    });
    it('status moves: staff accept/reject; only admin cancels; terminal states stay terminal', async () => {
      const mv = (uid: string, id: string, status: string) =>
        updateDoc(doc(as(env, uid), `quotations/${id}`), { status, statusNote: 'n', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await seedQuote('Q1', issued); await seedQuote('Q2', issued); await seedQuote('Q3', issued);
      await assertSucceeds(mv('staff1', 'Q1', 'accepted'));
      await assertSucceeds(mv('staff1', 'Q2', 'rejected'));
      await assertFails(mv('staff1', 'Q3', 'cancelled'));
      await assertSucceeds(mv('admin1', 'Q3', 'cancelled'));
      await assertFails(mv('admin1', 'Q2', 'accepted')); // rejected is terminal
      await assertFails(mv('admin1', 'Q3', 'accepted')); // cancelled is terminal
      await assertSucceeds(mv('admin1', 'Q1', 'cancelled')); // accepted -> cancelled by admin
    });
  });
});

describe('bills', () => {
  const issuedQ = { status: 'issued', number: `QT/${FY}/0001`, seq: 1, fy: FY, issuedAt: new Date(), issuedBy: 'staff1' };
  const bill = (seq: number, over: Record<string, unknown> = {}) => ({
    number: `BL/${FY}/${String(seq).padStart(4, '0')}`, seq, fy: FY, status: 'issued',
    quotationId: 'Q1', quotationNumber: `QT/${FY}/0001`, customerSnapshot: { name: 'Asha' }, lines: [line],
    totals: totals(), gst: gstOff, billDate: new Date(), createdBy: 'admin1',
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  function createBill(uid: string, id: string, seq: number, over = {}, counter = seq) {
    const db = as(env, uid);
    const b = writeBatch(db);
    b.set(doc(db, `bills/${id}`), bill(seq, { createdBy: uid, ...over }));
    b.set(doc(db, `counters/bill-${FY}`), { value: counter });
    return b.commit();
  }

  it('admin bills an issued quotation; staff cannot create bills', async () => {
    await seedQuote('Q1', issuedQ);
    await assertFails(createBill('staff1', 'B1', 1));
    await assertSucceeds(createBill('admin1', 'B1', 1));
  });
  it('cannot bill a draft or cancelled quotation, or more than its total', async () => {
    await seedQuote('Q1'); // draft
    await assertFails(createBill('admin1', 'B1', 1));
    await seedQuote('Q2', { ...issuedQ, status: 'cancelled' });
    await assertFails(createBill('admin1', 'B2', 1, { quotationId: 'Q2' }));
    await seedQuote('Q3', issuedQ);
    await assertFails(createBill('admin1', 'B3', 1, { quotationId: 'Q3', totals: totals({ subtotal: 200000, taxable: 200000, grandTotal: 200000 }) }));
  });
  it('staged billing (partial bill under quotation total) is allowed; numbering is gapless', async () => {
    await seedQuote('Q1', issuedQ);
    const half = totals({ subtotal: 50000, taxable: 50000, grandTotal: 50000 });
    await assertSucceeds(createBill('admin1', 'B1', 1, { totals: half }));
    await assertFails(createBill('admin1', 'B2', 3, { totals: half }, 3));
    await assertSucceeds(createBill('admin1', 'B2', 2, { totals: half }));
  });
  it('bill content is frozen; status moves limited; never deleted', async () => {
    await seedQuote('Q1', issuedQ);
    await seed(env, 'bills/B1', { ...bill(1), billDate: new Date(), createdAt: new Date(), updatedAt: new Date() });
    const db = as(env, 'admin1');
    await assertFails(updateDoc(doc(db, 'bills/B1'), { lines: [], updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'bills/B1'), { totals: totals({ grandTotal: 1, subtotal: 1, taxable: 1 }), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'bills/B1'), { status: 'paid', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(db, 'bills/B1'), { status: 'paid', paidAt: serverTimestamp(), paymentNote: 'UPI', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(db, 'bills/B1'), { status: 'cancelled', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'bills/B1'), { status: 'issued', statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() })); // cancelled is terminal
    await assertFails(deleteDoc(doc(db, 'bills/B1')));
  });
  it('staff can read bills', async () => {
    await seed(env, 'bills/B1', { x: 1 });
    await assertSucceeds(import('firebase/firestore').then(({ getDoc }) => getDoc(doc(as(env, 'staff1'), 'bills/B1'))));
  });
});
