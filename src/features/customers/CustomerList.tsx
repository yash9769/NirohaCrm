import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CUSTOMER_LIMIT, fetchCustomers, type CustomerDoc } from './api';

export function CustomerList() {
  const [rows, setRows] = useState<CustomerDoc[] | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  useEffect(() => { fetchCustomers().then(setRows).catch(() => setErr('Could not load customers.')); }, []);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows ?? []).filter((c) => !c.archived && (!type || c.type === type)
      && (!t || c.nameLower.includes(t) || c.phone.includes(t) || (c.companyName ?? '').toLowerCase().includes(t)));
  }, [rows, q, type]);
  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center', marginBottom: '.8rem' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>Customers</h2>
        <input placeholder="Search name / phone / company" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All</option><option value="individual">Individual (B2C)</option><option value="company">Company (B2B)</option></select>
        <Link to="/customers/new"><button>+ New customer</button></Link>
      </div>
      {err && <p className="error">{err}</p>}
      {!rows && !err && <p>Loading…</p>}
      {rows && rows.length >= CUSTOMER_LIMIT && <p className="hint">Showing the first {CUSTOMER_LIMIT} customers (A–Z).</p>}
      {rows && <table><thead><tr><th>Name</th><th>Type</th><th>Phone</th><th>City</th><th>GSTIN</th></tr></thead>
        <tbody>{shown.map((c) => (<tr key={c.id}>
          <td><Link to={`/customers/${c.id}`}>{c.name}</Link>{c.companyName ? ` (${c.companyName})` : ''}</td>
          <td>{c.type === 'company' ? 'B2B' : 'B2C'}</td><td>{c.phone}</td><td>{c.city}</td><td>{c.gstin}</td></tr>))}</tbody></table>}
    </section>
  );
}
