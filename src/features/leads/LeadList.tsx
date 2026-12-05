import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fmtDate } from '../../firebase/data';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, DueChip, Empty, Loading, PageHeader, StageBadge } from '../../components/ui';
import { fetchLeads, LEAD_LIMIT } from './api';

export function LeadList() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'board' | 'list'>(() => (localStorage.getItem('leadView') as 'board' | 'list') || 'board');
  const [stage, setStage] = useState<Stage | ''>('');
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  useEffect(() => { setQ(params.get('q') ?? ''); }, [params]);
  const [dueOnly, setDueOnly] = useState(false);
  const [laneOnPhone, setLaneOnPhone] = useState<Stage>('new_lead'); // phones show one stage at a time

  const load = () => { setLeads(null); setErr(''); fetchLeads().then(setLeads).catch(() => setErr('Could not load leads.')); };
  useEffect(load, []);
  useEffect(() => { localStorage.setItem('leadView', view); }, [view]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
    return (leads ?? []).filter((l) =>
      (!stage || l.stage === stage)
      && (!t || l.nameLower.includes(t) || l.phone.includes(t) || (l.companyName ?? '').toLowerCase().includes(t))
      && (!dueOnly || (l.nextFollowUpAt && l.nextFollowUpAt.toMillis() <= endOfToday.getTime() && l.stage !== 'won' && l.stage !== 'lost')));
  }, [leads, stage, q, dueOnly]);

  return (
    <>
      <PageHeader title="Leads" sub={leads ? `${leads.length} lead${leads.length === 1 ? '' : 's'}${leads.length >= LEAD_LIMIT ? `, showing the ${LEAD_LIMIT} most recently updated` : ''}` : undefined}
        actions={<Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link>} />
      <div className="toolbar">
        <div className="search"><Icon name="search" size={16} /><input placeholder="Search name, phone or company" aria-label="Search name, phone or company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {view === 'list' && <select style={{ width: 180 }} value={stage} onChange={(e) => setStage(e.target.value as Stage | '')} aria-label="Stage">
          <option value="">All stages</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>}
        <button className={`chip-toggle${dueOnly ? ' on' : ''}`} onClick={() => setDueOnly(!dueOnly)} aria-pressed={dueOnly}><Icon name="clock" size={15} />Follow-up due</button>
        <span className="grow" />
        <div className="seg" role="group" aria-label="View">
          <button className={view === 'board' ? 'on' : ''} aria-pressed={view === 'board'} onClick={() => setView('board')}><Icon name="board" size={15} />Board</button>
          <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={15} />List</button>
        </div>
        <button className="btn btn-ghost" onClick={load} title="Reload from the database"><Icon name="refresh" size={15} />Refresh</button>
      </div>
      <Alert>{err}</Alert>
      {!leads && !err && <Loading />}
      {leads && leads.length === 0 && <div className="card"><Empty icon="leads" title="No leads yet" text="Add your first enquiry to start the pipeline."
        action={<Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link>} /></div>}
      {leads && leads.length > 0 && view === 'board' && (
        <>
        <div className="lane-picker" role="group" aria-label="Stage to show">
          {STAGES.map((s) => (
            <button key={s} className={laneOnPhone === s ? 'on' : ''} aria-pressed={laneOnPhone === s} onClick={() => setLaneOnPhone(s)}>
              {STAGE_LABEL[s]}<span>{shown.filter((l) => l.stage === s).length}</span></button>))}
        </div>
        <div className="board">{STAGES.map((s) => {
          const col = shown.filter((l) => l.stage === s);
          return (
            <div className={`lane${laneOnPhone === s ? ' on' : ''}`} key={s}>
              <div className="lane-head">
                <div className="title">{STAGE_LABEL[s]}<span>{col.length}</span></div>
                <div className="kw-total">{col.reduce((a, l) => a + (l.systemSizeKw ?? 0), 0) ? `${Number(col.reduce((a, l) => a + (l.systemSizeKw ?? 0), 0).toFixed(1))} kW` : 'No size yet'}</div>
              </div>
              {col.map((l) => (
                <Link className="deal" key={l.id} to={`/leads/${l.id}`}>
                  <div className="name">{l.name}</div>
                  {l.companyName && <div className="co">{l.companyName}</div>}
                  <div className="meta">
                    {l.systemSizeKw ? <span className="kw">{l.systemSizeKw} kW</span> : null}
                    {l.city && <span>{l.city}</span>}
                    {s !== 'won' && s !== 'lost' && <DueChip at={l.nextFollowUpAt} />}
                  </div>
                </Link>))}
              {!col.length && <div className="lane-empty">No leads in this stage.</div>}
            </div>);
        })}</div></>)}
      {leads && leads.length > 0 && view === 'list' && (
        <div className="card"><div className="table-wrap"><table className="table stack">
          <thead><tr><th>Lead</th><th>Phone</th><th>Stage</th><th className="r">Size</th><th>Next follow-up</th><th>Updated</th></tr></thead>
          <tbody>{shown.map((l) => (<tr key={l.id}>
            <td className="cell-main"><Link className="primary" to={`/leads/${l.id}`}>{l.name}</Link><div className="secondary">{l.companyName ?? l.city ?? ''}</div></td>
            <td className="num" data-label="Phone"><a href={`tel:${l.phone}`}>{l.phone}</a></td><td data-label="Stage"><StageBadge stage={l.stage} /></td>
            <td className="r" data-label="Size">{l.systemSizeKw ? `${l.systemSizeKw} kW` : '—'}</td>
            <td data-label="Next follow-up">{l.nextFollowUpAt ? <DueChip at={l.nextFollowUpAt} /> : <span className="subtle">—</span>}</td>
            <td className="muted" data-label="Updated">{fmtDate(l.updatedAt, false)}</td></tr>))}</tbody></table></div>
          {!shown.length && <Empty icon="search" title="No matches" text="Try a different search or filter." />}</div>)}
    </>
  );
}
