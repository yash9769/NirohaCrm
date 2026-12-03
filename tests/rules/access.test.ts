import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { as, makeEnv, seed, seedUsers } from './helpers';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await makeEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); await seedUsers(env); });

const newUser = (by = 'admin1', role = 'staff') => ({
  email: 'n@x.in', displayName: 'New', role, active: true, createdAt: serverTimestamp(), createdBy: by,
});

describe('authentication gate', () => {
  it('unauthenticated users can read/write nothing', async () => {
    const db = as(env, null);
    await assertFails(getDoc(doc(db, 'leads/x')));
    await assertFails(getDoc(doc(db, 'settings/company')));
    await assertFails(getDoc(doc(db, 'users/admin1')));
  });
  it('a signed-up stranger with no users doc has no access', async () => {
    const db = as(env, 'stranger');
    await assertFails(getDoc(doc(db, 'leads/x')));
    await assertFails(getDoc(doc(db, 'components/x')));
    await assertFails(setDoc(doc(db, 'users/stranger'), newUser('stranger', 'admin'))); // cannot self-promote
  });
  it('a deactivated user is locked out of data but can read own users doc', async () => {
    const db = as(env, 'gone1');
    await assertFails(getDoc(doc(db, 'leads/x')));
    await assertFails(getDoc(doc(db, 'customers/x')));
    await assertSucceeds(getDoc(doc(db, 'users/gone1')));
  });
  it('unknown collections are denied even for admin', async () => {
    await assertFails(setDoc(doc(as(env, 'admin1'), 'secrets/x'), { a: 1 }));
    await assertFails(getDoc(doc(as(env, 'admin1'), 'secrets/x')));
  });
});

describe('users collection', () => {
  it('admin can create staff and admin docs', async () => {
    await assertSucceeds(setDoc(doc(as(env, 'admin1'), 'users/new1'), newUser()));
    await assertSucceeds(setDoc(doc(as(env, 'admin1'), 'users/new2'), newUser('admin1', 'admin')));
  });
  it('staff cannot create users', async () => {
    await assertFails(setDoc(doc(as(env, 'staff1'), 'users/new1'), newUser('staff1')));
  });
  it('active users can read the user directory; inactive and strangers cannot read others', async () => {
    await assertSucceeds(getDoc(doc(as(env, 'staff1'), 'users/staff1')));
    await assertSucceeds(getDoc(doc(as(env, 'staff1'), 'users/staff2')));
    await assertSucceeds(getDoc(doc(as(env, 'admin1'), 'users/staff2')));
    await assertFails(getDoc(doc(as(env, 'gone1'), 'users/staff2')));
    await assertFails(getDoc(doc(as(env, 'stranger'), 'users/staff2')));
  });
  it('staff cannot promote themselves or edit their doc', async () => {
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'users/staff1'), { role: 'admin' }));
    await assertFails(updateDoc(doc(as(env, 'staff1'), 'users/staff1'), { displayName: 'Z' }));
  });
  it('admin can deactivate a staff member and change their role', async () => {
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'users/staff1'), { active: false }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'users/staff2'), { role: 'admin' }));
  });
  it('admin cannot demote or deactivate themselves (no lock-out)', async () => {
    await assertFails(updateDoc(doc(as(env, 'admin1'), 'users/admin1'), { role: 'staff' }));
    await assertFails(updateDoc(doc(as(env, 'admin1'), 'users/admin1'), { active: false }));
    await assertSucceeds(updateDoc(doc(as(env, 'admin1'), 'users/admin1'), { displayName: 'Renamed' }));
  });
  it('users can never be deleted', async () => {
    await assertFails(deleteDoc(doc(as(env, 'admin1'), 'users/staff1')));
  });
  it('rejects bad role values and extra fields', async () => {
    await assertFails(setDoc(doc(as(env, 'admin1'), 'users/n'), newUser('admin1', 'owner')));
    await assertFails(setDoc(doc(as(env, 'admin1'), 'users/n'), { ...newUser(), extra: 1 }));
  });
});

describe('settings', () => {
  it('all active users read; only admin writes; only known ids', async () => {
    await seed(env, 'settings/company', { name: 'Niroha' });
    await assertSucceeds(getDoc(doc(as(env, 'staff1'), 'settings/company')));
    await assertFails(getDoc(doc(as(env, 'gone1'), 'settings/company')));
    await assertFails(setDoc(doc(as(env, 'staff1'), 'settings/company'), { name: 'Hacked' }));
    await assertSucceeds(setDoc(doc(as(env, 'admin1'), 'settings/company'), { name: 'Niroha Solar' }));
    await assertFails(setDoc(doc(as(env, 'admin1'), 'settings/other'), { a: 1 }));
  });
});
