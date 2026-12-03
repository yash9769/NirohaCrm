import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { STAGE_LABEL } from '../../domain/types';
import type { Quotation } from '../../domain/types';
import { BLANK_COMPANY, useCompany } from '../settings/useCompany';
import { createRevision, deleteDraft, fetchQuotation, issueQuotation, moveStatus } from './api';
import { PrintSheet, type PrintMode } from './PrintSheet';

export function QuotationView() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const company = useCompany() ?? BLANK_COMPANY;
  const [q, setQ] = useState<Quotation | null | undefined>(undefined);
  const [mode, setMode] = useState<PrintMode>('detailed');
  const [err, setErr] = useState('');
  const load = useCallback(() => fetchQuotation(id).then(setQ).catch(() => setErr('Could not load this quotation.')), [id]);
  useEffect(() => { load(); }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setErr('');
    try { await fn(); await load(); }
    catch { setErr('Action refused. This may be a permission limit, or someone else issued a number at the same moment; try again.'); }
  }
  if (q === undefined) return err ? <p className="error">{err}</p> : <p>Loading…</p>;
  if (q === null) return <p>Quotation not found.</p>;
  const frozen = q.status !== 'draft';
  return (
    <section>
      <div className="no-print">
        <div className="row-form" style={{ alignItems: 'center' }}>
          <h2 style={{ margin: 0, marginRight: 'auto' }}>{q.number ?? 'Draft quotation'} <small>({q.status}{q.revision > 1 ? `, revision ${q.revision}` : ''})</small></h2>
          <div role="group" aria-label="Print mode">
            <button className={mode === 'detailed' ? '' : 'secondary'} onClick={() => setMode('detailed')}>Detailed</button>{' '}
            <button className={mode === 'summary' ? '' : 'secondary'} onClick={() => setMode('summary')}>Summary</button></div>
          <button onClick={() => window.print()}>Print / Save as PDF</button>
        </div>
        {err && <p className="error">{err}</p>}
        <div className="row-form" style={{ margin: '.6rem 0' }}>
          {q.status === 'draft' && <>
            <Link to={`/quotations/${id}/edit`}><button className="secondary">Edit</button></Link>
            <button disabled={q.hasOverride && !admin} title={q.hasOverride && !admin ? 'Quotations with a rate override can only be issued by an admin' : ''}
              onClick={() => confirm('Issue this quotation? A number is assigned and the rates, items and totals are frozen.') && run(() => issueQuotation(q, user!.uid))}>Issue quotation</button>
            {admin && <button className="secondary" onClick={() => confirm('Delete this draft?') && run(async () => { await deleteDraft(id); nav('/quotations'); })}>Delete draft</button>}</>}
          {q.status === 'issued' && <>
            <button onClick={() => run(() => moveStatus(id, 'accepted', prompt('Note (optional)') ?? ''))}>Mark accepted</button>
            <button className="secondary" onClick={() => run(() => moveStatus(id, 'rejected', prompt('Reason (optional)') ?? ''))}>Mark rejected</button></>}
          {(q.status === 'issued' || q.status === 'accepted') && admin &&
            <button className="secondary" onClick={() => confirm('Cancel this quotation? This cannot be undone.') && run(() => moveStatus(id, 'cancelled', prompt('Reason (optional)') ?? ''))}>Cancel quotation</button>}
          {frozen && <button className="secondary" disabled={q.hasOverride && !admin}
            onClick={() => run(async () => nav(`/quotations/${await createRevision(q, user!.uid)}/edit`))}>Create revision (new draft)</button>}
          {q.leadId && <Link to={`/leads/${q.leadId}`}>Lead</Link>}{q.customerId && <Link to={`/customers/${q.customerId}`}>Customer</Link>}
        </div>
        {frozen && <p className="hint">Rates and totals are frozen. To change a price, create a revision.{q.statusNote ? ` Note: ${q.statusNote}` : ''}</p>}
        {q.leadId && <p className="hint">Lead stage reminder: after sending, move the lead to "{STAGE_LABEL.quotation_sent}".</p>}
      </div>
      <PrintSheet q={q} company={company} mode={mode} />
    </section>
  );
}
