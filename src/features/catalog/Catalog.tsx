import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useToast } from '../../components/Toast';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, useUsers } from '../../firebase/data';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../domain/money';
import type { Component } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Empty, Loading, Modal, PageHeader } from '../../components/ui';
import { CATEGORIES, createComponent, fetchComponents, fetchRateHistory, updateComponent, type ComponentInput, type RateEntry } from './api';

interface FormState { name: string; category: string; unit: string; rate: string; hsn: string; gst: string; active: boolean }
const blank: FormState = { name: '', category: CATEGORIES[0], unit: 'nos', rate: '', hsn: '', gst: '', active: true };

export function Catalog() {
  const { user, profile } = useAuth();
  const toast = useToast();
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
      setEditing(null); await load(); toast(editing === 'new' ? 'Component added to the catalog' : 'Component saved');
    } catch { setErr('Could not save. Check the rate and required fields.'); }
  }
  async function showHistory(c: Component) {
    try { setHist({ name: c.name, items: await fetchRateHistory(c.id) }); } catch { setErr('Could not load rate history.'); }
  }
  const cats = Array.from(new Set((rows ?? []).filter((c) => showInactive || c.active).map((c) => c.category)));
  return (
    <>
      <PageHeader title="Component catalog" sub={admin ? 'Prices here are used for new quotations. Issued quotations keep their own rates.' : 'Current prices used for new quotations.'}
        actions={admin && <button className="btn btn-primary" onClick={() => edit('new')}><Icon name="plus" size={16} />New component</button>} />
      <div className="toolbar">
        <div className="search"><Icon name="search" size={16} /><input placeholder="Search components" aria-label="Search components" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select style={{ width: 230 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        {admin && <label className="check"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />Show inactive</label>}
      </div>
      <Alert>{err}</Alert>
      {!rows && !err && <Loading />}
      {rows && !shown.length && <div className="card"><Empty icon="box" title={rows.length ? 'No matches' : 'Catalog is empty'} text={rows.length ? 'Try a different search.' : 'Add panels, inverters, structure, cabling and labour with their current rates.'} /></div>}
      {rows && shown.length > 0 && (cat ? [cat] : cats).filter((c) => shown.some((x) => x.category === c)).map((c) => (
        <div className="card" key={c} style={{ marginBottom: 16 }}>
          <div className="card-head" style={{ paddingBottom: 10 }}><h2>{c}</h2><span className="subtle">{shown.filter((x) => x.category === c).length} {shown.filter((x) => x.category === c).length === 1 ? 'item' : 'items'}</span></div>
          <div className="table-wrap"><table className="table stack">
            <thead><tr><th>Component</th><th>Unit</th><th className="r">Rate</th><th>HSN</th><th className="r">GST</th>{admin && <th className="r">Actions</th>}</tr></thead>
            <tbody>{shown.filter((x) => x.category === c).map((x) => (<tr key={x.id} style={x.active ? undefined : { opacity: .55 }}>
              <td className="cell-main"><span className="primary">{x.name}</span>{!x.active && <span className="tag inactive" style={{ marginLeft: 8 }}>Not in use</span>}</td>
              <td className="muted" data-label="Unit">{x.unit}</td><td className="r" data-label="Rate"><b>{formatINR(x.rate)}</b></td><td className="num muted" data-label="HSN">{x.hsn || '—'}</td><td className="r" data-label="GST">{x.gstRate != null ? `${x.gstRate}%` : '—'}</td>
              {admin && <td className="r cell-actions" style={{ whiteSpace: 'nowrap' }}><button className="btn btn-sm" onClick={() => edit(x)}><Icon name="edit" size={14} />Edit</button>{' '}
                <button className="btn btn-sm btn-ghost" onClick={() => showHistory(x)}><Icon name="history" size={14} />History</button></td>}</tr>))}</tbody></table></div>
        </div>))}
      {admin && editing && (
        <Modal title={editing === 'new' ? 'New component' : `Edit: ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={save} aria-label={editing === 'new' ? 'New component' : 'Edit component'}>
            <div className="form-grid">
              <label className="field full">Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></label>
              <label className="field">Category<select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="field">Unit<input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} required placeholder="nos, kW, m, set, job" /></label>
              <label className="field">Rate (₹ per unit)<input inputMode="decimal" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} required /></label>
              <label className="field">GST %<input type="number" min="0" max="40" step="0.01" value={f.gst} onChange={(e) => setF({ ...f, gst: e.target.value })} /></label>
              <label className="field">HSN / SAC code<input value={f.hsn} onChange={(e) => setF({ ...f, hsn: e.target.value })} maxLength={10} /></label>
              <label className="check" style={{ alignSelf: 'end', height: 38 }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Active (available for new quotations)</label>
            </div>
            {editing !== 'new' && <div className="alert info" style={{ marginTop: 16, marginBottom: 0 }}><Icon name="alert" size={17} /><div>Changing the rate affects <b>new</b> quotations only and is recorded in the rate history.</div></div>}
            <Alert>{err}</Alert>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button><button className="btn btn-primary">Save</button></div>
          </form>
        </Modal>)}
      {hist && (
        <Modal title={`Rate history — ${hist.name}`} onClose={() => setHist(null)}>
          <table className="table stack"><thead><tr><th>Version</th><th className="r">Rate</th><th>Changed by</th><th>When</th></tr></thead>
            <tbody>{hist.items.map((h) => <tr key={h.rev}><td data-label="Version">v{h.rev}</td><td className="r" data-label="Rate">{formatINR(h.rate)}</td><td data-label="Changed by">{users[h.changedBy]?.displayName ?? ''}</td><td className="muted" data-label="When">{fmtDate(h.changedAt)}</td></tr>)}</tbody></table>
        </Modal>)}
    </>
  );
}
