import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fmtDate } from '../../firebase/data';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';
import { fetchLeads, LEAD_LIMIT } from './api';

export function LeadList() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'board' | 'list'>('board');
  const [stage, setStage] = useState<Stage | ''>('');
  const [q, setQ] = useState('');
  const [dueOnly, setDueOnly] = useState(false);

  const load = () => { setLeads(null); fetchLeads().then(setLeads).catch(() => setErr('Could not load leads.')); };
  useEffect(load, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const now = Date.now();
    return (leads ?? []).filter((l) =>
      (!stage || l.stage === stage)
      && (!t || l.nameLower.includes(t) || l.phone.includes(t) || (l.companyName ?? '').toLowerCase().includes(t))
      && (!dueOnly || (l.nextFollowUpAt && l.nextFollowUpAt.toMillis() <= now && l.stage !== 'won' && l.stage !== 'lost')));
  }, [leads, stage, q, dueOnly]);

  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center', marginBottom: '.8rem' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>Leads</h2>
        <input placeholder="Search name / phone / company" value={q} onChange={(e) => setQ(e.target.value)} />
        {view === 'list' && <select value={stage} onChange={(e) => setStage(e.target.value as Stage | '')}>
          <option value="">All stages</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>}
        <label style={{ display: 'flex', gap: '.3rem', alignItems: 'center' }}><input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />Follow-up due</label>
        <button className="secondary" onClick={() => setView(view === 'board' ? 'list' : 'board')}>{view === 'board' ? 'List view' : 'Board view'}</button>
        <button className="secondary" onClick={load}>Refresh</button>
        <Link to="/leads/new"><button>+ New lead</button></Link>
      </div>
      {err && <p className="error">{err}</p>}
      {!leads && !err && <p>Loading…</p>}
      {leads && leads.length >= LEAD_LIMIT && <p className="hint">Showing the {LEAD_LIMIT} most recently updated leads.</p>}
      {leads && view === 'board' && (
        <div className="board">{STAGES.map((s) => {
          const col = shown.filter((l) => l.stage === s);
          return (<div className="col" key={s}><h4>{STAGE_LABEL[s]} ({col.length})</h4>
            {col.map((l) => (<div className="lead-card" key={l.id}>
              <Link to={`/leads/${l.id}`}>{l.name}</Link>
              <div>{l.companyName ?? ''}</div><div>{l.phone}{l.systemSizeKw ? ` · ${l.systemSizeKw} kW` : ''}</div>
              {l.nextFollowUpAt && <div className="hint">Follow-up: {fmtDate(l.nextFollowUpAt)}</div>}
            </div>))}</div>);
        })}</div>)}
      {leads && view === 'list' && (
        <table><thead><tr><th>Name</th><th>Phone</th><th>Stage</th><th>Size</th><th>Next follow-up</th><th>Updated</th></tr></thead>
          <tbody>{shown.map((l) => (<tr key={l.id}>
            <td><Link to={`/leads/${l.id}`}>{l.name}</Link>{l.companyName ? ` (${l.companyName})` : ''}</td>
            <td>{l.phone}</td><td>{STAGE_LABEL[l.stage]}</td><td>{l.systemSizeKw ? `${l.systemSizeKw} kW` : ''}</td>
            <td>{fmtDate(l.nextFollowUpAt)}</td><td>{fmtDate(l.updatedAt, false)}</td></tr>))}</tbody></table>)}
    </section>
  );
}
