import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR } from '../../domain/money';
import { fmtDate, useUsers } from '../../firebase/data';
import type { Quotation, QuoteStatus } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Empty, Loading, PageHeader, QuoteBadge } from '../../components/ui';
import { fetchQuotations } from './api';

const TABS: ['' | QuoteStatus, string][] = [['', 'All'], ['draft', 'Drafts'], ['issued', 'Issued'], ['accepted', 'Accepted'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];

export function QuotationList() {
  const users = useUsers();
  const [rows, setRows] = useState<Quotation[] | null>(null);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState<'' | QuoteStatus>('');
  const [q, setQ] = useState('');
  useEffect(() => { fetchQuotations().then(setRows).catch(() => setErr('Could not load quotations.')); }, []);
  const shown = useMemo(() => (rows ?? []).filter((r) => (!status || r.status === status)
    && (!q || (r.number ?? '').toLowerCase().includes(q.toLowerCase()) || r.customerSnapshot.name.toLowerCase().includes(q.toLowerCase())
      || (r.customerSnapshot.companyName ?? '').toLowerCase().includes(q.toLowerCase()))), [rows, status, q]);
  return (
    <>
      <PageHeader title="Quotations" sub="Drafts can be edited. Issued quotations are numbered and frozen."
        actions={<Link className="btn btn-primary" to="/quotations/new"><Icon name="plus" size={16} />New quotation</Link>} />
      <div className="tabs" role="tablist">{TABS.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={status === v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{label}
          <span className="n">{(rows ?? []).filter((r) => !v || r.status === v).length}</span></button>))}</div>
      <div className="toolbar"><div className="search"><Icon name="search" size={16} /><input placeholder="Search number or customer" aria-label="Search number or customer" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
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
    </>
  );
}
