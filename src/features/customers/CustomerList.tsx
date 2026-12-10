import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon';
import { Alert, Avatar, Empty, Loading, PageHeader } from '../../components/ui';
import { useAuth } from '../auth/AuthContext';
import { useToast } from '../../components/Toast';
import { downloadCsv } from '../../firebase/csv';
import type { Page } from '../../firebase/paging';
import { fetchAllCustomers, fetchCustomersPage, type CustomerDoc } from './api';

export function CustomerList() {
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const toast = useToast();
  const [rows, setRows] = useState<CustomerDoc[] | null>(null);
  const [cursor, setCursor] = useState<Page<CustomerDoc>['cursor']>(null);
  const [done, setDone] = useState(true);
  const [more, setMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | 'individual' | 'company'>('');
  const load = useCallback(() => {
    setRows(null); setErr('');
    fetchCustomersPage().then((p) => { setRows(p.items); setCursor(p.cursor); setDone(p.done); }).catch(() => setErr('Could not load customers. Check your connection and try again.'));
  }, []);
  useEffect(load, [load]);
  async function loadMore() {
    setMore(true);
    try { const p = await fetchCustomersPage(cursor); setRows((xs) => [...(xs ?? []), ...p.items]); setCursor(p.cursor); setDone(p.done); }
    catch { toast('Could not load more customers.', 'error'); }
    setMore(false);
  }
  async function exportCsv() {
    setExporting(true);
    try {
      const all = (await fetchAllCustomers()).filter((c) => showArchived || !c.archived);
      downloadCsv(`niroha-customers-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Name', 'Company', 'Type', 'Phone', 'Email', 'Address', 'City', 'Pincode', 'GSTIN', 'PAN', 'Notes'],
        all.map((c) => [c.name, c.companyName, c.type === 'company' ? 'Company' : 'Individual', c.phone, c.email, c.address, c.city, c.pincode, c.gstin, c.pan, c.notes]));
      toast(`Exported ${all.length} customer${all.length === 1 ? '' : 's'} to a CSV file`);
    } catch { toast('The export failed. Try again.', 'error'); }
    setExporting(false);
  }
  const live = (rows ?? []).filter((c) => showArchived || !c.archived);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return live.filter((c) => (!type || c.type === type)
      && (!t || c.nameLower.includes(t) || c.phone.includes(t) || (c.companyName ?? '').toLowerCase().includes(t)));
  }, [live, q, type]);
  const n = (t: string) => live.filter((c) => !t || c.type === t).length;
  return (
    <>
      <PageHeader title="Customers" sub={rows ? `${live.length} customer${live.length === 1 ? '' : 's'} loaded${done ? '' : ', more available'}` : undefined}
        actions={<><button className="btn" onClick={exportCsv} disabled={exporting} title="Download all customers as a spreadsheet (CSV)"><Icon name="download" size={16} />{exporting ? 'Exporting…' : 'Export CSV'}</button>
          <Link className="btn btn-primary" to="/customers/new"><Icon name="plus" size={16} />New customer</Link></>} />
      <div className="tabs" role="tablist">
        {([['', 'All'], ['individual', 'Individuals'], ['company', 'Companies and societies']] as const).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={type === v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{label}<span className="n">{n(v)}</span></button>))}
      </div>
      <div className="toolbar"><div className="search"><Icon name="search" size={16} /><input placeholder="Filter by name, phone or company" aria-label="Filter by name, phone or company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {admin && <button className={`chip-toggle${showArchived ? ' on' : ''}`} onClick={() => setShowArchived(!showArchived)} aria-pressed={showArchived}><Icon name="box" size={15} />Archived</button>}</div>
      <Alert>{err}</Alert>
      {!rows && !err && <Loading />}
      {rows && (
        <div className="card">
          {shown.length ? <div className="table-wrap"><table className="table stack">
            <thead><tr><th>Customer</th><th>Type</th><th>Phone</th><th>City</th><th>GSTIN</th></tr></thead>
            <tbody>{shown.map((c) => (<tr key={c.id}>
              <td className="cell-main"><div className="person"><Avatar name={c.companyName ?? c.name} /><div>
                <Link className="primary" to={`/customers/${c.id}`}>{c.companyName ?? c.name}</Link>{c.archived && <span className="tag" style={{ marginLeft: 8 }}>Archived</span>}
                {c.companyName && <div className="secondary">{c.name}</div>}</div></div></td>
              <td className="muted" data-label="Type">{c.type === 'company' ? 'Company' : 'Individual'}</td>
              <td className="num" data-label="Phone"><a href={`tel:${c.phone}`}>{c.phone}</a></td><td className="muted" data-label="City">{c.city ?? '—'}</td><td className="num muted" data-label="GSTIN">{c.gstin ?? '—'}</td></tr>))}</tbody></table></div>
            : <Empty icon="customers" title={live.length ? 'No matches' : 'No customers yet'} text={live.length ? 'Try a different search.' : 'Convert a lead or add a customer directly.'} />}
        </div>)}
      {rows && rows.length > 0 && !done && <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}><button className="btn" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load more customers'}</button></div>}
    </>
  );
}
