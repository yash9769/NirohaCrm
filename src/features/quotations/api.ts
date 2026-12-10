import {
  addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp,
  Timestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../../firebase/init';
import { clean } from '../../firebase/data';
import { fetchAll, fetchPage, type Page } from '../../firebase/paging';
import { formatINR } from '../../domain/money';
import type { CustomerSnapshot, Quotation, QuoteStatus } from '../../domain/types';
import { fyLabel, pad, type FormulaRef, type PricedLine, type Totals } from '../../engine';

export interface DraftPayload {
  customerSnapshot: CustomerSnapshot; formula: FormulaRef; variables: Record<string, number | string>;
  lines: PricedLine[]; totals: Totals; gst: { enabled: boolean; mode: 'intra' | 'inter' };
  hasOverride: boolean; overrideReason?: string; validUntil?: Date; notes?: string; terms?: string;
  leadId?: string; customerId?: string;
}

/** Strip undefined (Firestore rejects it) from a line before storing. */
const storedLine = (l: PricedLine) => clean({ ...l });

function body(p: DraftPayload) {
  return clean({
    customerSnapshot: clean({ ...p.customerSnapshot }), formula: p.formula, variables: p.variables,
    lines: p.lines.map(storedLine), totals: p.totals, gst: p.gst, hasOverride: p.hasOverride,
    overrideReason: p.hasOverride ? p.overrideReason : undefined,
    validUntil: p.validUntil ? Timestamp.fromDate(p.validUntil) : undefined,
    notes: p.notes, terms: p.terms, leadId: p.leadId, customerId: p.customerId,
    pricedAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}

export async function createDraft(p: DraftPayload, uid: string, extra: { revisionOf?: string; revision?: number } = {}): Promise<string> {
  const ref = await addDoc(collection(db, 'quotations'), {
    ...body(p), status: 'draft', revision: extra.revision ?? 1, ...clean({ revisionOf: extra.revisionOf }),
    createdBy: uid, createdAt: serverTimestamp(),
  });
  return ref.id;
}
export async function updateDraft(id: string, p: DraftPayload): Promise<void> {
  // optional fields the user cleared must be removed, not left stale
  const patch: Record<string, unknown> = body(p);
  for (const k of ['validUntil', 'notes', 'terms', 'overrideReason']) if (!(k in patch)) patch[k] = deleteField();
  await updateDoc(doc(db, 'quotations', id), patch);
}
export async function deleteDraft(id: string) { await deleteDoc(doc(db, 'quotations', id)); }

const asQuote = (d: { id: string; data(): unknown }) => ({ id: d.id, ...(d.data() as object) }) as Quotation;
export async function fetchQuotation(id: string): Promise<Quotation | null> {
  const s = await getDoc(doc(db, 'quotations', id));
  return s.exists() ? asQuote(s) : null;
}
export const fetchQuotationsPage = (cursor: Page<Quotation>['cursor'] = null) => fetchPage<Quotation>('quotations', 'createdAt', 'desc', cursor);
export const fetchAllQuotations = () => fetchAll<Quotation>('quotations', 'createdAt', 'desc');
/** Single-field filter only (no composite index); newest first on the client. */
export async function fetchQuotationsFor(field: 'leadId' | 'customerId', id: string): Promise<Quotation[]> {
  const s = await getDocs(query(collection(db, 'quotations'), where(field, '==', id), limit(50)));
  return s.docs.map(asQuote).sort((a, b) => b.createdAt?.toMillis() - a.createdAt?.toMillis());
}

/**
 * Issue = assign the next gapless number for the financial year and freeze.
 * Counter bump + quotation update happen in ONE transaction; the rules verify both.
 */
/** Stages before "Quotation sent": issuing a quotation from a lead in one of these moves the lead forward. */
const BEFORE_QUOTE = ['new_lead', 'contacted', 'site_visit'];

export async function issueQuotation(q: Quotation, uid: string): Promise<string> {
  const fy = fyLabel(new Date());
  const counterRef = doc(db, 'counters', `quotation-${fy}`);
  const qRef = doc(db, 'quotations', q.id);
  const leadRef = q.leadId ? doc(db, 'leads', q.leadId) : null;
  return runTransaction(db, async (tx) => {
    // all reads first (Firestore transaction rule)
    const c = await tx.get(counterRef);
    const lead = leadRef ? await tx.get(leadRef) : null;
    const seq = (c.exists() ? (c.data().value as number) : 0) + 1;
    const number = `QT/${fy}/${pad(seq)}`;
    tx.set(counterRef, { value: seq });
    tx.update(qRef, { status: 'issued', number, seq, fy, issuedAt: serverTimestamp(), issuedBy: uid, updatedAt: serverTimestamp() });
    if (q.leadId || q.customerId) {
      tx.set(doc(collection(db, 'interactions')), clean({
        type: 'document', leadId: q.leadId, customerId: q.customerId, quotationId: q.id,
        body: `Quotation ${number} issued for ${formatINR(q.totals.grandTotal)}`, createdBy: uid, createdAt: serverTimestamp(),
      }));
    }
    // move the lead to "Quotation sent", with the stage-change history entry the rules require
    if (leadRef && lead?.exists() && BEFORE_QUOTE.includes(lead.data().stage)) {
      const ev = doc(collection(db, 'interactions'));
      tx.set(ev, { type: 'stage_change', leadId: q.leadId, fromStage: lead.data().stage, toStage: 'quotation_sent',
        body: `Quotation ${number} issued`, createdBy: uid, createdAt: serverTimestamp() });
      tx.update(leadRef, { stage: 'quotation_sent', lastStageChangeId: ev.id, stageUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    return number;
  });
}

export async function moveStatus(id: string, status: Exclude<QuoteStatus, 'draft' | 'issued'>, note: string): Promise<void> {
  await updateDoc(doc(db, 'quotations', id), clean({
    status, statusNote: note || undefined, statusUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
}

/** A revision is a NEW draft copied from a frozen quotation; the original is never edited. */
export function payloadOf(q: Quotation): DraftPayload {
  return {
    customerSnapshot: q.customerSnapshot, formula: q.formula, variables: q.variables, lines: q.lines, totals: q.totals,
    gst: q.gst, hasOverride: q.hasOverride, overrideReason: q.overrideReason, validUntil: q.validUntil?.toDate(),
    notes: q.notes, terms: q.terms, leadId: q.leadId, customerId: q.customerId,
  };
}
/** A revision gets a fresh validity period (same number of days as the original, from today). */
export function createRevision(q: Quotation, uid: string) {
  const days = q.validUntil ? Math.max(1, Math.round((q.validUntil.toMillis() - (q.issuedAt ?? q.createdAt).toMillis()) / 86400000)) : 15;
  return createDraft({ ...payloadOf(q), validUntil: new Date(Date.now() + days * 86400000) }, uid, { revisionOf: q.id, revision: q.revision + 1 });
}
