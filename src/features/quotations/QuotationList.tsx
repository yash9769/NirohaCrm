import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR } from '../../domain/money';
import { fmtDate, useUsers } from '../../firebase/data';
import type { Quotation, QuoteStatus } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Empty, Loading, PageHeader, QuoteBadge } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { downloadCsv } from '../../firebase/csv';
import type { Page } from '../../firebase/paging';
import { fetchAllQuotations, fetchQuotationsPage } from './api';

const TABS: ['' | QuoteStatus, string][] = [['', 'All'], ['draft', 'Drafts'], ['issued', 'Issued'], ['accepted', 'Accepted'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];

export function QuotationList() {
  const users = useUsers();
  const toast = useToast();
  const [rows, setRows] = useState<Quotation[] | null>(null);
  const [cursor, setCursor] = useState<Page<Quotation>['cursor']>(null);
  const [done, setDone] = useState(true);
  const [more, setMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState<'' | QuoteStatus>('');
  const [q, setQ] = useState('');
  const load = useCallback(() => {
    setRows(null); setErr('');
    fetchQuotationsPage().then((p) => { setRows(p.items); setCursor(p.cursor); setDone(p.done); }).catch(() => setErr('Could not load quotations. Check your connection and try again.'));
  }, []);
  useEffect(load, [load]);
  async function loadMore() {
    setMore(true);
    try { const p = await fetchQuotationsPage(cursor); setRows((xs) => [...(xs ?? []), ...p.items]); setCursor(p.cursor); setDone(p.done); }
    catch { toast('Could not load more quotations.', 'error'); }
    setMore(false);
  }
  async function exportCsv() {
    setExporting(true);
    try {
      const all = await fetchAllQuotations();
      const d = (t?: { toDate(): Date }) => t?.toDate().toISOString().slice(0, 10);
      downloadCsv(`niroha-quotations-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Number', 'Status', 'Revision', 'Customer', 'Company', 'Phone', 'Subtotal (INR)', 'Discount (INR)', 'GST (INR)', 'Total (INR)', 'Created', 'Issued', 'Created by'],
        all.map((r) => [r.number ?? 'Draft', r.status, r.revision, r.customerSnapshot.name, r.customerSnapshot.companyName, r.customerSnapshot.phone,
          r.totals.subtotal / 100, r.totals.discount / 100, (r.totals.cgst + r.totals.sgst + r.totals.igst) / 100, r.totals.grandTotal / 100, d(r.createdAt), d(r.issuedAt), users[r.createdBy]?.displayName]));
      toast(`Exported ${all.length} quotation${all.length === 1 ? '' : 's'} to a CSV file`);
    } catch { toast('The export failed. Try again.', 'error'); }
    setExporting(false);
  }
  const shown = useMemo(() => (rows ?? []).filter((r) => (!status || r.status === status)
    && (!q || (r.number ?? '').toLowerCase().includes(q.toLowerCase()) || r.customerSnapshot.name.toLowerCase().includes(q.toLowerCase())
      || (r.customerSnapshot.companyName ?? '').toLowerCase().includes(q.toLowerCase()))), [rows, status, q]);
  return (
    <>
      <PageHeader title="Quotations" sub="Drafts can be edited. Issued quotations are numbered and frozen."
        actions={<><button className="btn" onClick={exportCsv} disabled={exporting} title="Download all quotations as a spreadsheet (CSV)"><Icon name="download" size={16} />{exporting ? 'Exporting…' : 'Export CSV'}</button>
          <Link className="btn btn-primary" to="/quotations/new"><Icon name="plus" size={16} />New quotation</Link></>} />
      <div className="tabs" role="tablist">{TABS.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={status === v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{label}
          <span className="n">{(rows ?? []).filter((r) => !v || r.status === v).length}</span></button>))}</div>
      <div className="toolbar"><div className="search"><Icon name="search" size={16} /><input placeholder="Filter by number or customer" aria-label="Filter by number or customer" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <Alert>{err}</Alert>
      {!rows && !err && <Loading />}
      {rows && <div className="card">
        {shown.length ? <div className="table-wrap"><table className="table stack">
          <thead><tr><th>Quotation</th><th>Customer</th><th className="r">Amount</th><th>Status</th><th>Created</th></tr></thead>
          <tbody>{shown.map((r) => (<tr key={r.id}>
            <td className="cell-main"><Link className="primary" to={`/quotations/${r.id}`}>{r.number ?? 'Draft'}</Link>{r.revision > 1 && <div className="secondary">Revision {r.revision}</div>}</td>
            <td data-label="Customer"><div><div className="primary">{r.customerSnapshot.companyName ?? r.customerSnapshot.name}</div>{r.customerSnapshot.companyName && <div className="secondary">{r.customerSnapshot.name}</div>}</div></td>
            <td className="r" data-label="Amount"><b>{formatINR(r.totals.grandTotal)}</b></td><td data-label="Status"><QuoteBadge status={r.status} /></td>
            <td data-label="Created"><div><div>{fmtDate(r.createdAt, false)}</div><div className="secondary">{users[r.createdBy]?.displayName ?? ''}</div></div></td></tr>))}</tbody></table></div>
          : <Empty icon="quote" title={rows.length ? 'No quotations here' : 'No quotations yet'} text={rows.length ? 'Try another tab or search.' : 'Create one from a lead, a customer, or here.'}
            action={!rows.length && <Link className="btn btn-primary" to="/quotations/new"><Icon name="plus" size={16} />New quotation</Link>} />}
      </div>}
      {rows && rows.length > 0 && !done && <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}><button className="btn" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load more quotations'}</button></div>}
    </>
  );
}
