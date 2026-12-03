import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatINR } from '../../domain/money';
import { fmtDate } from '../../firebase/data';
import type { Quotation } from '../../domain/types';
import { fetchQuotations } from './api';

export function QuotationList() {
  const [rows, setRows] = useState<Quotation[] | null>(null);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { fetchQuotations().then(setRows).catch(() => setErr('Could not load quotations.')); }, []);
  const shown = useMemo(() => (rows ?? []).filter((r) => (!status || r.status === status)
    && (!q || (r.number ?? '').toLowerCase().includes(q.toLowerCase()) || r.customerSnapshot.name.toLowerCase().includes(q.toLowerCase()))), [rows, status, q]);
  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center', marginBottom: '.8rem' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>Quotations</h2>
        <input placeholder="Search number / customer" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>
          {['draft', 'issued', 'accepted', 'rejected', 'cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
        <Link to="/quotations/new"><button>+ New quotation</button></Link>
      </div>
      {err && <p className="error">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && <table><thead><tr><th>Number</th><th>Customer</th><th>Total</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>{shown.map((r) => (<tr key={r.id}><td><Link to={`/quotations/${r.id}`}>{r.number ?? 'Draft'}</Link></td>
          <td>{r.customerSnapshot.name}</td><td>{formatINR(r.totals.grandTotal)}</td><td>{r.status}</td><td>{fmtDate(r.createdAt, false)}</td></tr>))}</tbody></table>}
    </section>
  );
}
