import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';

export const PROJECT_ID = 'niroha-crm-test';

export async function makeEnv(): Promise<RulesTestEnvironment> {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':');
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host, port: Number(port) },
  });
}

/** Seed users: admin1, staff1, staff2, gone1 (inactive staff). 'stranger' has an Auth identity but no users doc. */
export async function seedUsers(env: RulesTestEnvironment) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const base = { createdAt: Timestamp.now(), createdBy: 'bootstrap' };
    await setDoc(doc(db, 'users/admin1'), { email: 'a@x.in', displayName: 'Admin', role: 'admin', active: true, ...base });
    await setDoc(doc(db, 'users/staff1'), { email: 's1@x.in', displayName: 'Staff 1', role: 'staff', active: true, ...base });
    await setDoc(doc(db, 'users/staff2'), { email: 's2@x.in', displayName: 'Staff 2', role: 'staff', active: true, ...base });
    await setDoc(doc(db, 'users/gone1'), { email: 'g@x.in', displayName: 'Gone', role: 'staff', active: false, ...base });
  });
}

export const as = (env: RulesTestEnvironment, uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

/** Write a doc bypassing rules (test fixtures). */
export async function seed(env: RulesTestEnvironment, path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}

export const totals = (over: Record<string, number> = {}) => ({
  subtotal: 100000, discount: 0, taxable: 100000, cgst: 0, sgst: 0, igst: 0, roundOff: 0, grandTotal: 100000,
  ...over,
});
