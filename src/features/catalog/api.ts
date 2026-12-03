import { collection, doc, getDocs, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase/init';
import { clean } from '../../firebase/data';
import type { Component } from '../../domain/types';

export const CATEGORIES = ['Solar panel', 'Inverter', 'Mounting structure', 'Cabling & BOS', 'Earthing & lightning arrestor',
  'Meter & net-metering', 'Labour & installation', 'Transport', 'Other'];

export interface ComponentInput {
  name: string; category: string; unit: string; ratePaise: number; hsn?: string; gstRate?: number; active: boolean; notes?: string;
}
export async function fetchComponents(): Promise<Component[]> {
  const s = await getDocs(query(collection(db, 'components'), orderBy('nameLower')));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }) as Component);
}
export interface RateEntry { rev: number; rate: number; changedBy: string; changedAt: { toDate(): Date } }
export async function fetchRateHistory(id: string): Promise<RateEntry[]> {
  const s = await getDocs(query(collection(db, 'components', id, 'rateHistory'), orderBy('rev', 'desc')));
  return s.docs.map((d) => d.data() as RateEntry);
}
/** Component + rateHistory/1 in one batch (rules require both). */
export async function createComponent(i: ComponentInput, uid: string): Promise<void> {
  const ref = doc(collection(db, 'components'));
  const b = writeBatch(db);
  b.set(ref, clean({
    name: i.name.trim(), nameLower: i.name.trim().toLowerCase(), category: i.category, unit: i.unit.trim(), rate: i.ratePaise,
    hsn: i.hsn?.trim(), gstRate: i.gstRate, active: i.active, notes: i.notes, rev: 1,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  b.set(doc(ref, 'rateHistory', '1'), { rate: i.ratePaise, rev: 1, changedBy: uid, changedAt: serverTimestamp() });
  await b.commit();
}
/** A rate change bumps rev and appends history in the same batch; other edits don't. */
export async function updateComponent(old: Component, i: ComponentInput, uid: string): Promise<void> {
  const ref = doc(db, 'components', old.id);
  const b = writeBatch(db);
  const rateChanged = i.ratePaise !== old.rate;
  const rev = rateChanged ? old.rev + 1 : old.rev;
  b.update(ref, {
    name: i.name.trim(), nameLower: i.name.trim().toLowerCase(), category: i.category, unit: i.unit.trim(), rate: i.ratePaise,
    hsn: i.hsn?.trim() ?? '', gstRate: i.gstRate ?? 0, active: i.active, rev, updatedAt: serverTimestamp(),
  });
  if (rateChanged) b.set(doc(ref, 'rateHistory', String(rev)), { rate: i.ratePaise, rev, changedBy: uid, changedAt: serverTimestamp() });
  await b.commit();
}
