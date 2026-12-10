import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { as, makeEnv, seed, seedUsers } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await makeEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); await seedUsers(env); });

const lead = (uid: string, over: Record<string, unknown> = {}) => ({
  name: 'Ramesh Patil', nameLower: 'ramesh patil', phone: '9820000000', customerType: 'individual',
  stage: 'new_lead', createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});
const stageEvent = (uid: string, leadId: string, from: string, to: string, over = {}) => ({
  type: 'stage_change', leadId, fromStage: from, toStage: to, body: 'moved',
  createdBy: uid, createdAt: serverTimestamp(), ...over,
});
/** Seed a lead (rules bypassed) so update tests start from a known state. */
const seedLead = (id = 'L1', over: Record<string, unknown> = {}) =>
  seed(env, `leads/${id}`, {
    name: 'Ramesh Patil', nameLower: 'ramesh patil', phone: '9820000000', customerType: 'individual',
    stage: 'new_lead', createdBy: 'staff1', createdAt: new Date(), updatedAt: new Date(), ...over,
  });

describe('leads', () => {
  it('staff can create a lead only as new_lead, owned by themselves', async () => {
    const db = as(env, 'staff1');
    await assertSucceeds(setDoc(doc(db, 'leads/L1'), lead('staff1')));
    await assertFails(setDoc(doc(db, 'leads/L2'), lead('staff1', { stage: 'won' })));
    await assertFails(setDoc(doc(db, 'leads/L3'), lead('staff2'))); // spoofed createdBy
    await assertFails(setDoc(doc(db, 'leads/L4'), lead('staff1', { name: '' })));
    await assertFails(setDoc(doc(db, 'leads/L5'), lead('staff1', { stage: 'bogus' })));
    await assertFails(setDoc(doc(db, 'leads/L6'), lead('staff1', { rogue: 1 })));
  });
  it('inactive/anonymous cannot create', async () => {
    await assertFails(setDoc(doc(as(env, 'gone1'), 'leads/L1'), lead('gone1')));
    await assertFails(setDoc(doc(as(env, null), 'leads/L1'), lead('x')));
  });
  it('staff can edit details without a stage change; cannot rewrite createdBy', async () => {
    await seedLead();
    const db = as(env, 'staff2');
    await assertSucceeds(updateDoc(doc(db, 'leads/L1'), { notes: 'called', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, 'leads/L1'), { createdBy: 'staff2', updatedAt: serverTimestamp() }));
  });
  it('stage change without a history interaction is rejected', async () => {
    await seedLead();
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), {
      stage: 'contacted', lastStageChangeId: 'nope', updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), { stage: 'contacted', updatedAt: serverTimestamp() }));
  });
  it('stage change succeeds in one batch with a matching stage_change interaction', async () => {
    await seedLead();
    const db = as(env, 'staff1');
    const b = writeBatch(db);
    b.set(doc(db, 'interactions/I1'), stageEvent('staff1', 'L1', 'new_lead', 'contacted'));
    b.update(doc(db, 'leads/L1'), { stage: 'contacted', lastStageChangeId: 'I1', stageUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  it('stage change fails when the interaction does not match (wrong from/to/lead/author)', async () => {
    await seedLead();
    const db = as(env, 'staff1');
    const attempt = async (ev: Record<string, unknown>) => {
      const b = writeBatch(db);
      b.set(doc(db, 'interactions/IX'), ev);
      b.update(doc(db, 'leads/L1'), { stage: 'contacted', lastStageChangeId: 'IX', updatedAt: serverTimestamp() });
      return b.commit();
    };
    await assertFails(attempt(stageEvent('staff1', 'L1', 'new_lead', 'negotiation')));
    await assertFails(attempt(stageEvent('staff1', 'L1', 'site_visit', 'contacted')));
    await assertFails(attempt(stageEvent('staff1', 'OTHER', 'new_lead', 'contacted')));
    await assertFails(attempt(stageEvent('staff1', 'L1', 'new_lead', 'contacted', { type: 'note' })));
  });
  it('lost requires a reason; won requires value and wonAt', async () => {
    await seedLead('L1', { stage: 'negotiation' });
    const db = as(env, 'staff1');
    const move = (id: string, to: string, extra: Record<string, unknown>) => {
      const b = writeBatch(db);
      b.set(doc(db, `interactions/${id}`), stageEvent('staff1', 'L1', 'negotiation', to));
      b.update(doc(db, 'leads/L1'), { stage: to, lastStageChangeId: id, updatedAt: serverTimestamp(), ...extra });
      return b.commit();
    };
    await assertFails(move('I1', 'lost', {}));
    await assertFails(move('I2', 'won', { wonValue: 500000 }));
    await assertFails(move('I3', 'won', { wonValue: -5, wonAt: serverTimestamp() }));
    await assertSucceeds(move('I4', 'won', { wonValue: 50000000, wonAt: serverTimestamp() }));
  });
  it('lost with reason succeeds', async () => {
    await seedLead('L1', { stage: 'negotiation' });
    const db = as(env, 'staff1');
    const b = writeBatch(db);
    b.set(doc(db, 'interactions/I1'), stageEvent('staff1', 'L1', 'negotiation', 'lost'));
    b.update(doc(db, 'leads/L1'), { stage: 'lost', lastStageChangeId: 'I1', lostReason: 'Price', updatedAt: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  it('staff cannot tamper with wonValue after the fact; admin can', async () => {
    await seedLead('L1', { stage: 'won', wonValue: 100, wonAt: new Date() });
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), { wonValue: 999999, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'leads/L1'), { wonValue: 999999, updatedAt: serverTimestamp() }));
  });
  it('only an admin can archive or restore a lead; staff can still edit an archived lead\'s other fields', async () => {
    await seedLead('L1');
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), { archived: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'leads/L1'), { archived: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), { notes: 'still editable', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'leads/L1'), { archived: false, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'leads/L1'), { archived: false, updatedAt: serverTimestamp() }));
  });
  it('a lead cannot be created already archived', async () => {
    await assertFails(setDoc(doc(as(env, 'staff1'), 'leads/L9'), lead('staff1', { archived: true })));
  });
  it('staff can assign a lead to a colleague', async () => {
    await seedLead('L1');
    await assertSucceeds(updateDoc(doc(as(env, 'staff2'), 'leads/L1'), { assignedTo: 'staff1', updatedAt: serverTimestamp() }));
  });
  it('leads are never deleted', async () => {
    await seedLead();
    await assertFails(deleteDoc(doc(as(env, 'admin1'), 'leads/L1')));
  });
});

describe('interactions (append-only)', () => {
  const note = (uid: string, over = {}) => ({
    type: 'call', leadId: 'L1', body: 'spoke', createdBy: uid, createdAt: serverTimestamp(), ...over,
  });
  it('active users can append; history cannot be edited or deleted by anyone', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'staff1'), 'interactions/I1'), note('staff1')));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'interactions/I1'), { body: 'rewritten' }));
    await assertFails(updateDoc(doc(as(env, 'admin1'), 'interactions/I1'), { body: 'rewritten' }));
    await assertFails(deleteDoc(doc(as(env, 'admin1'), 'interactions/I1')));
    await assertSucceeds(getDoc(doc(as(env, 'staff2'), 'interactions/I1')));
  });
  it('rejects spoofed author, missing target, bad type', async () => {
    const db = as(env, 'staff1');
    await assertFails(setDoc(doc(db, 'interactions/I2'), note('staff2')));
    const { leadId: _omit, ...noTarget } = note('staff1');
    await assertFails(setDoc(doc(db, 'interactions/I3'), noTarget));
    await assertFails(setDoc(doc(db, 'interactions/I4'), note('staff1', { type: 'gossip' })));
  });
  it('customer-level communication is allowed', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'staff1'), 'interactions/I5'),
      { type: 'email', customerId: 'C1', body: 'sent brochure', createdBy: 'staff1', createdAt: serverTimestamp() }));
  });
});

describe('customers', () => {
  const cust = (uid: string, over = {}) => ({
    type: 'individual', name: 'Asha', nameLower: 'asha', phone: '9000000000',
    createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  it('staff create/update B2C and B2B; company needs companyName; GSTIN format checked', async () => {
    const db = as(env, 'staff1');
    await assertSucceeds(setDoc(doc(db, 'customers/C1'), cust('staff1')));
    await assertFails(setDoc(doc(db, 'customers/C2'), cust('staff1', { type: 'company' })));
    await assertSucceeds(setDoc(doc(db, 'customers/C3'), cust('staff1', { type: 'company', companyName: 'Acme Pvt Ltd', gstin: '27ABCDE1234F1Z5' })));
    await assertFails(setDoc(doc(db, 'customers/C4'), cust('staff1', { type: 'company', companyName: 'X', gstin: 'BADGSTIN' })));
  });
  it('only an admin can archive a customer', async () => {
    await seed(env, 'customers/C1', { type: 'individual', name: 'A', nameLower: 'a', phone: '1', createdBy: 'staff1', createdAt: new Date(), updatedAt: new Date() });
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'customers/C1'), { archived: true, updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'customers/C1'), { archived: true, updatedAt: serverTimestamp() }));
  });
  it('no deletes; createdBy immutable', async () => {
    await seed(env, 'customers/C1', { type: 'individual', name: 'A', nameLower: 'a', phone: '1', createdBy: 'staff1', createdAt: new Date(), updatedAt: new Date() });
    await assertFails(deleteDoc(doc(as(env, 'admin1'), 'customers/C1')));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'customers/C1'), { createdBy: 'staff2', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(as(env, 'staff1'), 'customers/C1'), { address: 'Belapur', updatedAt: serverTimestamp() }));
  });
});

describe('component catalog and rate history', () => {
  const comp = (over = {}) => ({
    name: 'Mono PERC 550W', nameLower: 'mono perc 550w', category: 'panel', unit: 'nos', rate: 1800000,
    hsn: '85414300', gstRate: 12, active: true, rev: 1, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const hist = (rev: number, rate: number) => ({ rate, rev, changedBy: 'admin1', changedAt: serverTimestamp() });

  it('staff can read but not write', async () => {
    await seed(env, 'components/P1', { ...comp(), createdAt: new Date(), updatedAt: new Date() });
    await assertSucceeds(getDoc(doc(as(env, 'staff1'), 'components/P1')));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'components/P1'), { rate: 1, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as(env, 'staff1'), 'components/P2'), comp()));
  });
  it('admin creates a component together with rateHistory/1', async () => {
    const db = as(env, 'admin1');
    const b = writeBatch(db);
    b.set(doc(db, 'components/P1'), comp());
    b.set(doc(db, 'components/P1/rateHistory/1'), hist(1, 1800000));
    await assertSucceeds(b.commit());
    await assertFails(setDoc(doc(db, 'components/P2'), comp())); // no history doc
  });
  it('rate change needs rev+1 and a matching history entry', async () => {
    await seed(env, 'components/P1', { ...comp(), createdAt: new Date(), updatedAt: new Date() });
    const db = as(env, 'admin1');
    await assertFails(updateDoc(doc(db, 'components/P1'), { rate: 1900000, updatedAt: serverTimestamp() })); // no rev bump
    const bad = writeBatch(db);
    bad.update(doc(db, 'components/P1'), { rate: 1900000, rev: 2, updatedAt: serverTimestamp() });
    bad.set(doc(db, 'components/P1/rateHistory/2'), hist(2, 1700000)); // history disagrees
    await assertFails(bad.commit());
    const ok = writeBatch(db);
    ok.update(doc(db, 'components/P1'), { rate: 1900000, rev: 2, updatedAt: serverTimestamp() });
    ok.set(doc(db, 'components/P1/rateHistory/2'), hist(2, 1900000));
    await assertSucceeds(ok.commit());
  });
  it('non-rate edits (name, deactivate) need no history; no deletes; history immutable', async () => {
    await seed(env, 'components/P1', { ...comp(), createdAt: new Date(), updatedAt: new Date() });
    await seed(env, 'components/P1/rateHistory/1', { rate: 1800000, rev: 1, changedBy: 'admin1', changedAt: new Date() });
    const db = as(env, 'admin1');
    await assertSucceeds(updateDoc(doc(db, 'components/P1'), { active: false, updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(db, 'components/P1')));
    await assertFails(updateDoc(doc(db, 'components/P1/rateHistory/1'), { rate: 1 }));
    await assertFails(deleteDoc(doc(db, 'components/P1/rateHistory/1')));
    await assertFails(getDoc(doc(as(env, 'staff1'), 'components/P1/rateHistory/1'))); // history admin-only
  });
  it('rejects negative or float rates', async () => {
    const db = as(env, 'admin1');
    for (const [i, rate] of [-1, 10.5].entries()) {
      const b = writeBatch(db);
      b.set(doc(db, `components/N${i}`), comp({ rate }));
      b.set(doc(db, `components/N${i}/rateHistory/1`), hist(1, rate));
      await assertFails(b.commit());
    }
  });
});

describe('formulas', () => {
  const f = (over = {}) => ({ key: 'std', version: 1, name: 'Standard', definition: { expr: 'x' }, createdBy: 'admin1', createdAt: serverTimestamp(), ...over });
  it('admin creates immutable versioned formulas; id must be key_vN', async () => {
    const db = as(env, 'admin1');
    await assertSucceeds(setDoc(doc(db, 'formulas/std_v1'), f()));
    await assertFails(setDoc(doc(db, 'formulas/wrong'), f({ version: 2 })));
    await assertFails(updateDoc(doc(db, 'formulas/std_v1'), { name: 'edited' }));
    await assertFails(deleteDoc(doc(db, 'formulas/std_v1')));
    await assertFails(setDoc(doc(as(env, 'staff1'), 'formulas/std_v2'), f({ version: 2, createdBy: 'staff1' })));
    await assertSucceeds(getDoc(doc(as(env, 'staff1'), 'formulas/std_v1')));
  });
});
