import {
  addDoc, collection, deleteField, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, Timestamp,
  where, writeBatch,
} from 'firebase/firestore';
import { db } from '../../firebase/init';
import { clean } from '../../firebase/data';
import { fetchAll, fetchPage, type Page } from '../../firebase/paging';
import type { CustomerType, Interaction, InteractionType, Lead, Stage } from '../../domain/types';

export const fetchLeadsPage = (cursor: Page<Lead>['cursor'] = null) => fetchPage<Lead>('leads', 'updatedAt', 'desc', cursor);
export const fetchAllLeads = () => fetchAll<Lead>('leads', 'updatedAt', 'desc');

/** Admin only (rules): hide a lead from lists and the dashboard, or bring it back. History stays. */
export async function setLeadArchived(id: string, archived: boolean): Promise<void> {
  await writeBatch(db).update(doc(db, 'leads', id), { archived, updatedAt: serverTimestamp() }).commit();
}

/** Assign (or unassign) a lead, and record who did it in the history. */
export async function assignLead(leadId: string, assigneeId: string | null, assigneeName: string, byUid: string): Promise<void> {
  const b = writeBatch(db);
  b.update(doc(db, 'leads', leadId), { assignedTo: assigneeId ?? deleteField(), updatedAt: serverTimestamp() });
  b.set(doc(collection(db, 'interactions')), {
    type: 'note', leadId, body: assigneeId ? `Assigned to ${assigneeName}` : 'Assignment removed', createdBy: byUid, createdAt: serverTimestamp(),
  });
  await b.commit();
}
export async function fetchLead(id: string): Promise<Lead | null> {
  const s = await getDoc(doc(db, 'leads', id));
  return s.exists() ? ({ id: s.id, ...s.data() } as Lead) : null;
}
export async function fetchInteractions(field: 'leadId' | 'customerId', id: string): Promise<Interaction[]> {
  const s = await getDocs(query(collection(db, 'interactions'), where(field, '==', id), orderBy('createdAt', 'desc'), limit(200)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }) as Interaction);
}

export interface LeadInput {
  name: string; phone: string; email?: string; customerType: CustomerType; companyName?: string;
  address?: string; city?: string; source?: string; systemSizeKw?: number; notes?: string;
}

export async function createLead(input: LeadInput, uid: string): Promise<string> {
  const ref = doc(collection(db, 'leads'));
  const b = writeBatch(db);
  b.set(ref, {
    ...clean({ ...input }), nameLower: input.name.trim().toLowerCase(), stage: 'new_lead', assignedTo: uid,
    createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  b.set(doc(collection(db, 'interactions')), {
    type: 'note', leadId: ref.id, body: 'Lead created', createdBy: uid, createdAt: serverTimestamp(),
  });
  await b.commit();
  return ref.id;
}

export async function updateLead(id: string, input: LeadInput): Promise<void> {
  // Empty optional fields are removed from the document (deleteField), not left stale.
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) patch[k] = v === undefined || v === '' ? deleteField() : v;
  patch.nameLower = input.name.trim().toLowerCase();
  patch.updatedAt = serverTimestamp();
  await writeBatch(db).update(doc(db, 'leads', id), patch).commit();
}

export interface StageChange { to: Stage; note?: string; lostReason?: string; wonValuePaise?: number }
/** Stage change + mandatory history entry in ONE batch (rules verify them together). */
export async function changeStage(lead: Lead, ch: StageChange, uid: string): Promise<void> {
  const evRef = doc(collection(db, 'interactions'));
  const b = writeBatch(db);
  b.set(evRef, clean({
    type: 'stage_change', leadId: lead.id, fromStage: lead.stage, toStage: ch.to, body: ch.note,
    createdBy: uid, createdAt: serverTimestamp(),
  }));
  const patch: Record<string, unknown> = {
    stage: ch.to, lastStageChangeId: evRef.id, stageUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  if (ch.to === 'lost') patch.lostReason = ch.lostReason;
  if (ch.to === 'won') { patch.wonValue = ch.wonValuePaise; patch.wonAt = serverTimestamp(); }
  b.update(doc(db, 'leads', lead.id), patch);
  await b.commit();
}

export async function addInteraction(
  target: { leadId?: string; customerId?: string },
  type: InteractionType, body: string, uid: string, extra: { visitAt?: Date; outcome?: string } = {},
): Promise<void> {
  await addDoc(collection(db, 'interactions'), clean({
    type, ...target, body, outcome: extra.outcome,
    visitAt: extra.visitAt ? Timestamp.fromDate(extra.visitAt) : undefined,
    createdBy: uid, createdAt: serverTimestamp(),
  }));
}

export async function setFollowUp(leadId: string, when: Date | null, note: string): Promise<void> {
  const b = writeBatch(db);
  b.update(doc(db, 'leads', leadId), {
    nextFollowUpAt: when ? Timestamp.fromDate(when) : null, nextFollowUpNote: note, updatedAt: serverTimestamp(),
  });
  await b.commit();
}

/** Leads and customers already using this phone number (exact match), to warn before creating a duplicate. */
export async function findByPhone(phone: string): Promise<{ kind: 'lead' | 'customer'; id: string; name: string; detail: string }[]> {
  const p = phone.trim();
  if (p.replace(/\D/g, '').length < 8) return [];
  const [ls, cs] = await Promise.all([
    getDocs(query(collection(db, 'leads'), where('phone', '==', p), limit(3))),
    getDocs(query(collection(db, 'customers'), where('phone', '==', p), limit(3))),
  ]);
  return [
    ...ls.docs.map((d) => ({ kind: 'lead' as const, id: d.id, name: d.data().name as string, detail: d.data().stage as string })),
    ...cs.docs.map((d) => ({ kind: 'customer' as const, id: d.id, name: (d.data().companyName ?? d.data().name) as string, detail: 'customer' })),
  ];
}
