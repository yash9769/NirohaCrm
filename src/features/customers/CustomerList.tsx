import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { Alert, Avatar, Empty, Loading, PageHeader } from '../../components/ui';
import { CUSTOMER_LIMIT, fetchCustomers, type CustomerDoc } from './api';

export function CustomerList() {
  const [rows, setRows] = useState<CustomerDoc[] | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | 'individual' | 'company'>('');
  useEffect(() => { fetchCustomers().then(setRows).catch(() => setErr('Could not load customers.')); }, []);
  const live = (rows ?? []).filter((c) => !c.archived);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return live.filter((c) => (!type || c.type === type)
      && (!t || c.nameLower.includes(t) || c.phone.includes(t) || (c.companyName ?? '').toLowerCase().includes(t)));
  }, [live, q, type]);
  const n = (t: string) => live.filter((c) => !t || c.type === t).length;
  return (
    <>
      <PageHeader title="Customers" sub={rows ? `${live.length} customer${live.length === 1 ? '' : 's'}${rows.length >= CUSTOMER_LIMIT ? `, showing the first ${CUSTOMER_LIMIT} A to Z` : ''}` : undefined}
        actions={<Link className="btn btn-primary" to="/customers/new"><Icon name="plus" size={16} />New customer</Link>} />
      <div className="tabs" role="tablist">
        {([['', 'All'], ['individual', 'Individuals'], ['company', 'Companies and societies']] as const).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={type === v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{label}<span className="n">{n(v)}</span></button>))}
      </div>
      <div className="toolbar"><div className="search"><Icon name="search" size={16} /><input placeholder="Search name, phone or company" aria-label="Search name, phone or company" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <Alert>{err}</Alert>
      {!rows && !err && <Loading />}
      {rows && (
        <div className="card">
          {shown.length ? <div className="table-wrap"><table className="table stack">
            <thead><tr><th>Customer</th><th>Type</th><th>Phone</th><th>City</th><th>GSTIN</th></tr></thead>
            <tbody>{shown.map((c) => (<tr key={c.id}>
              <td className="cell-main"><div className="person"><Avatar name={c.companyName ?? c.name} /><div>
                <Link className="primary" to={`/customers/${c.id}`}>{c.companyName ?? c.name}</Link>
                {c.companyName && <div className="secondary">{c.name}</div>}</div></div></td>
              <td className="muted" data-label="Type">{c.type === 'company' ? 'Company' : 'Individual'}</td>
              <td className="num" data-label="Phone"><a href={`tel:${c.phone}`}>{c.phone}</a></td><td className="muted" data-label="City">{c.city ?? '—'}</td><td className="num muted" data-label="GSTIN">{c.gstin ?? '—'}</td></tr>))}</tbody></table></div>
            : <Empty icon="customers" title={live.length ? 'No matches' : 'No customers yet'} text={live.length ? 'Try a different search.' : 'Convert a lead or add a customer directly.'} />}
        </div>)}
    </>
  );
}
