import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { formatINR } from '../../domain/money';
import type { Quotation } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Empty, Loading, PageHeader, QuoteBadge } from '../../components/ui';
import { BLANK_COMPANY, useCompany } from '../settings/useCompany';
import { createRevision, deleteDraft, fetchQuotation, issueQuotation, moveStatus } from './api';
import { PrintSheet, type PrintMode } from './PrintSheet';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/Confirm';

export function QuotationView() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const company = useCompany() ?? BLANK_COMPANY;
  const [q, setQ] = useState<Quotation | null | undefined>(undefined);
  const [mode, setMode] = useState<PrintMode>('detailed');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => { // shrink the A4 sheet to fit narrow screens so the whole quotation is readable without sideways scrolling
    const el = paper.current; if (!el) return;
    const fit = () => { const inner = el.clientWidth - 2 * parseFloat(getComputedStyle(el).paddingLeft); setZoom(Math.min(1, inner / 794)); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, [q]);
  const load = useCallback(() => fetchQuotation(id).then(setQ).catch(() => { setErr('Could not load this quotation.'); setQ(null); }), [id]);
  useEffect(() => { load(); }, [load]);

  const toast = useToast();
  const ask = useConfirm();
  async function run(fn: () => Promise<unknown>, done?: string) {
    setErr(''); setBusy(true);
    try { const r = await fn(); await load(); if (done) toast(typeof r === 'string' && done.includes('{n}') ? done.replace('{n}', r) : done.replace(' {n}', '')); }
    catch { setErr('Action refused. This may be a permission limit, or someone else issued a number at the same moment; please try again.'); }
    setBusy(false);
  }
  if (q === undefined) return <Loading />;
  if (q === null) return <><Alert>{err}</Alert><Empty icon="quote" title="Quotation not found" action={<Link className="btn" to="/quotations">All quotations</Link>} /></>;
  const mine = q.createdBy === user?.uid;
  const canEditDraft = q.status === 'draft' && (admin || (mine && !q.hasOverride));
  const frozen = q.status !== 'draft';
  const c = q.customerSnapshot;
  // WhatsApp: opens the chat with a ready message; the PDF (Print / Save as PDF) is attached by the user
  const waDigits = (c.phone ?? '').replace(/\D/g, '');
  const waNumber = waDigits.length === 10 ? `91${waDigits}` : waDigits;
  const waText = `Namaste ${c.name}, please find your solar quotation ${q.number ?? ''} from ${company.name} for ${formatINR(q.totals.grandTotal)}`
    + `${q.validUntil ? `, valid until ${q.validUntil.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}. The PDF is attached.`;
  const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`;
  return (
    <>
      <div className="no-print">
        <PageHeader back={{ to: '/quotations', label: 'Quotations' }} title={q.number ?? 'Draft quotation'} badge={<QuoteBadge status={q.status} />}
          sub={<><span>{c.companyName ?? c.name}</span><span className="num" style={{ fontWeight: 600, color: 'var(--ink)' }}>{formatINR(q.totals.grandTotal)}</span>{q.revision > 1 && <span>Revision {q.revision}</span>}</>}
          actions={<>
            <div className="seg" role="group" aria-label="Print mode">
              <button className={mode === 'detailed' ? 'on' : ''} aria-pressed={mode === 'detailed'} onClick={() => setMode('detailed')}>Detailed</button>
              <button className={mode === 'summary' ? 'on' : ''} aria-pressed={mode === 'summary'} onClick={() => setMode('summary')}>Summary</button></div>
            <button className="btn btn-primary" onClick={() => window.print()}><Icon name="printer" size={16} />Print / Save as PDF</button>
            {frozen && q.status !== 'cancelled' && waNumber.length >= 10 && <a className="btn" href={waUrl} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={16} />Send on WhatsApp</a>}
          </>} />
        <Alert>{err}</Alert>
        <div style={{ marginBottom: 18 }}><div className="toolbar" style={{ marginBottom: 12 }}>
          {q.status === 'draft' && <>
            {canEditDraft && <Link className="btn" to={`/quotations/${id}/edit`}><Icon name="edit" size={16} />Edit</Link>}
            {canEditDraft && <button className="btn btn-primary" disabled={busy}
              onClick={async () => { if (await ask({ title: 'Issue this quotation?', text: 'A number is assigned and the rates, items and totals are frozen. To change a price later you create a revision.', confirmLabel: 'Issue quotation' })) run(() => issueQuotation(q, user!.uid), 'Quotation {n} issued'); }}><Icon name="check" size={16} />Issue quotation</button>}
            {!canEditDraft && <span className="muted">{q.hasOverride ? 'This draft has a rate override; only an admin can edit or issue it.' : 'Only the person who created this draft, or an admin, can edit or issue it.'}</span>}
            {admin && <button className="btn btn-danger" disabled={busy} onClick={async () => { if (await ask({ title: 'Delete this draft?', text: 'Drafts have no number yet, so nothing is lost from your numbering.', confirmLabel: 'Delete draft', danger: true })) run(async () => { await deleteDraft(id); nav('/quotations'); }); }}><Icon name="trash" size={16} />Delete draft</button>}</>}
          {q.status === 'issued' && <>
            <button className="btn btn-primary" disabled={busy} onClick={async () => { const r = await ask({ title: 'Mark as accepted?', noteLabel: 'Note (optional)', confirmLabel: 'Mark accepted' }); if (r) run(() => moveStatus(id, 'accepted', r.note), 'Marked as accepted'); }}><Icon name="check" size={16} />Mark accepted</button>
            <button className="btn" disabled={busy} onClick={async () => { const r = await ask({ title: 'Mark as rejected?', noteLabel: 'Reason (optional)', confirmLabel: 'Mark rejected' }); if (r) run(() => moveStatus(id, 'rejected', r.note), 'Marked as rejected'); }}><Icon name="x" size={16} />Mark rejected</button></>}
          {frozen && <button className="btn" disabled={busy || (q.hasOverride && !admin)}
            onClick={() => run(async () => nav(`/quotations/${await createRevision(q, user!.uid)}/edit`))}><Icon name="copy" size={16} />Create revision</button>}
          {(q.status === 'issued' || q.status === 'accepted') && admin &&
            <button className="btn btn-danger" disabled={busy} onClick={async () => { const r = await ask({ title: 'Cancel this quotation?', text: 'This cannot be undone.', noteLabel: 'Reason (optional)', confirmLabel: 'Cancel quotation', danger: true }); if (r) run(() => moveStatus(id, 'cancelled', r.note), 'Quotation cancelled'); }}>Cancel quotation</button>}
          <span style={{ flex: 1 }} />
          {q.leadId && <Link className="btn btn-ghost" to={`/leads/${q.leadId}`}><Icon name="leads" size={15} />Lead</Link>}
          {q.customerId && <Link className="btn btn-ghost" to={`/customers/${q.customerId}`}><Icon name="customers" size={15} />Customer</Link>}
        </div>
        {frozen && <div className="alert info"><Icon name="alert" size={17} /><div>Rates and totals are frozen. To change a price, create a revision.{q.statusNote ? ` Note: ${q.statusNote}` : ''}</div></div>}
        </div>
      </div>
      <div className="paper" ref={paper}><div style={{ zoom }} className="sheet-zoom"><PrintSheet q={q} company={company} mode={mode} /></div></div>
    </>
  );
}
