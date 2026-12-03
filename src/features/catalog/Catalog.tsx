import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, useUsers } from '../../firebase/data';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../domain/money';
import type { Component } from '../../domain/types';
import { CATEGORIES, createComponent, fetchComponents, fetchRateHistory, updateComponent, type ComponentInput, type RateEntry } from './api';

interface FormState { name: string; category: string; unit: string; rate: string; hsn: string; gst: string; active: boolean }
const blank: FormState = { name: '', category: CATEGORIES[0], unit: 'nos', rate: '', hsn: '', gst: '', active: true };

export function Catalog() {
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const users = useUsers();
  const [rows, setRows] = useState<Component[] | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Component | 'new' | null>(null);
  const [f, setF] = useState<FormState>(blank);
  const [hist, setHist] = useState<{ name: string; items: RateEntry[] } | null>(null);

  const load = () => fetchComponents().then(setRows).catch(() => setErr('Could not load the catalog.'));
  useEffect(() => { load(); }, []);
  const shown = useMemo(() => (rows ?? []).filter((c) =>
    (showInactive || c.active) && (!cat || c.category === cat) && (!q || c.nameLower.includes(q.toLowerCase()))), [rows, q, cat, showInactive]);

  function edit(c: Component | 'new') {
    setEditing(c); setErr('');
    setF(c === 'new' ? blank : { name: c.name, category: c.category, unit: c.unit, rate: String(paiseToRupees(c.rate)),
      hsn: c.hsn ?? '', gst: c.gstRate != null ? String(c.gstRate) : '', active: c.active });
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    try {
      const input: ComponentInput = { name: f.name, category: f.category, unit: f.unit, ratePaise: rupeesToPaise(f.rate),
        hsn: f.hsn || undefined, gstRate: f.gst ? Number(f.gst) : undefined, active: f.active };
      if (editing === 'new') await createComponent(input, user!.uid); else await updateComponent(editing!, input, user!.uid);
      setEditing(null); await load();
    } catch { setErr('Could not save. Check the rate and required fields.'); }
  }
  async function showHistory(c: Component) {
    try { setHist({ name: c.name, items: await fetchRateHistory(c.id) }); } catch { setErr('Could not load rate history.'); }
  }
  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center', marginBottom: '.8rem' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>Component catalog</h2>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        {admin && <label style={{ display: 'flex', gap: '.3rem' }}><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label>}
        {admin && <button onClick={() => edit('new')}>+ New component</button>}
      </div>
      {err && <p className="error">{err}</p>}
      {admin && editing && (
        <form onSubmit={save} className="card" style={{ width: 'min(720px,100%)', marginBottom: '1rem' }}>
          <h3>{editing === 'new' ? 'New component' : `Edit: ${editing.name}`}</h3>
          <div className="grid2">
            <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
            <label>Category<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Unit<input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} required /></label>
            <label>Rate (₹ per unit)<input inputMode="decimal" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} required /></label>
            <label>HSN code<input value={f.hsn} onChange={(e) => setF({ ...f, hsn: e.target.value })} maxLength={10} /></label>
            <label>GST %<input type="number" min="0" max="40" step="0.01" value={f.gst} onChange={(e) => setF({ ...f, gst: e.target.value })} /></label>
          </div>
          <label style={{ display: 'flex', gap: '.4rem' }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active (available for new quotations)</label>
          <p className="hint">Changing the rate affects <b>new</b> quotations only. Issued quotations and bills keep the rate they were created with.</p>
          <div className="row-form"><button>Save</button><button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button></div>
        </form>)}
      {hist && (<div className="card" style={{ width: 'min(520px,100%)', marginBottom: '1rem' }}>
        <h3>Rate history — {hist.name}</h3>
        <table><tbody>{hist.items.map((h) => <tr key={h.rev}><td>v{h.rev}</td><td>{formatINR(h.rate)}</td><td>{users[h.changedBy]?.displayName ?? ''}</td><td>{fmtDate(h.changedAt)}</td></tr>)}</tbody></table>
        <button className="secondary" onClick={() => setHist(null)}>Close</button></div>)}
      {!rows && !err && <p>Loading…</p>}
      {rows && <table><thead><tr><th>Name</th><th>Category</th><th>Unit</th><th>Rate</th><th>HSN</th><th>GST %</th>{admin && <th />}</tr></thead>
        <tbody>{shown.map((c) => (<tr key={c.id} style={c.active ? undefined : { opacity: .5 }}>
          <td>{c.name}</td><td>{c.category}</td><td>{c.unit}</td><td>{formatINR(c.rate)}</td><td>{c.hsn}</td><td>{c.gstRate ?? ''}</td>
          {admin && <td><button className="secondary" onClick={() => edit(c)}>Edit</button> <button className="secondary" onClick={() => showHistory(c)}>History</button></td>}</tr>))}</tbody></table>}
    </section>
  );
}
