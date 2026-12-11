import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { downloadCsv } from '../../firebase/csv';
import { fmtDate, useUsers } from '../../firebase/data';
import type { Page } from '../../firebase/paging';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';
import { Icon } from '../../components/Icon';
import { Alert, Avatar, DueChip, Empty, Loading, PageHeader, StageBadge } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { changeStage, fetchAllLeads, fetchLeadsPage } from './api';
import { MoveStageDialog } from './MoveStageDialog';

type Sort = 'updated' | 'name' | 'size' | 'followup';
const SORTS: [Sort, string][] = [['updated', 'Recently updated'], ['followup', 'Next follow-up'], ['name', 'Name A to Z'], ['size', 'Largest system']];
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

export function LeadList() {
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const users = useUsers();
  const toast = useToast();
  const [items, setItems] = useState<Lead[] | null>(null);
  const [cursor, setCursor] = useState<Page<Lead>['cursor']>(null);
  const [done, setDone] = useState(true);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'board' | 'list'>(() => (localStorage.getItem('leadView') as 'board' | 'list') || 'board');
  const [stage, setStage] = useState<Stage | ''>('');
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  useEffect(() => { setQ(params.get('q') ?? ''); }, [params]);
  const [dueOnly, setDueOnly] = useState(false);
  const [mine, setMine] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState<Sort>('updated');
  const [laneOnPhone, setLaneOnPhone] = useState<Stage>('new_lead'); // phones show one stage at a time
  const [moving, setMoving] = useState<{ lead: Lead; to?: Stage } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overLane, setOverLane] = useState<Stage | null>(null);
  const [exporting, setExporting] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones: filters are tucked away until asked for

  const load = useCallback(() => {
    setItems(null); setErr('');
    fetchLeadsPage().then((p) => { setItems(p.items); setCursor(p.cursor); setDone(p.done); }).catch(() => setErr('Could not load leads. Check your connection and try again.'));
  }, []);
  useEffect(load, [load]);
  useEffect(() => { localStorage.setItem('leadView', view); }, [view]);

  async function loadMore() {
    setMore(true);
    try { const p = await fetchLeadsPage(cursor); setItems((xs) => [...(xs ?? []), ...p.items]); setCursor(p.cursor); setDone(p.done); }
    catch { toast('Could not load more leads.', 'error'); }
    setMore(false);
  }
  async function exportCsv() {
    setExporting(true);
    try {
      const all = (await fetchAllLeads()).filter((l) => showArchived || !l.archived);
      downloadCsv(`niroha-leads-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Name', 'Phone', 'Email', 'Company', 'Type', 'Stage', 'System size (kW)', 'City', 'Source', 'Assigned to', 'Next follow-up', 'Order value (INR)', 'Lost reason', 'Created', 'Updated'],
        all.map((l) => [l.name, l.phone, l.email, l.companyName, l.customerType === 'company' ? 'Company' : 'Individual', STAGE_LABEL[l.stage], l.systemSizeKw, l.city, l.source,
          l.assignedTo ? users[l.assignedTo]?.displayName : '', l.nextFollowUpAt?.toDate().toISOString().slice(0, 16).replace('T', ' '),
          l.wonValue != null ? l.wonValue / 100 : '', l.lostReason, l.createdAt?.toDate().toISOString().slice(0, 10), l.updatedAt?.toDate().toISOString().slice(0, 10)]));
      toast(`Exported ${all.length} lead${all.length === 1 ? '' : 's'} to a CSV file`);
    } catch { toast('The export failed. Try again.', 'error'); }
    setExporting(false);
  }

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const endOfToday = new Date(); endOfToday.setHours(23, 59, 59, 999);
    const rows = (items ?? []).filter((l) =>
      (showArchived || !l.archived)
      && (!stage || l.stage === stage)
      && (!mine || l.assignedTo === user?.uid)
      && (!t || l.nameLower.includes(t) || l.phone.includes(t) || (l.companyName ?? '').toLowerCase().includes(t))
      && (!dueOnly || (l.nextFollowUpAt && l.nextFollowUpAt.toMillis() <= endOfToday.getTime() && l.stage !== 'won' && l.stage !== 'lost')));
    const by: Record<Sort, (a: Lead, b: Lead) => number> = {
      updated: (a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0),
      name: (a, b) => a.nameLower.localeCompare(b.nameLower),
      size: (a, b) => (b.systemSizeKw ?? 0) - (a.systemSizeKw ?? 0),
      followup: (a, b) => (a.nextFollowUpAt?.toMillis() ?? Infinity) - (b.nextFollowUpAt?.toMillis() ?? Infinity),
    };
    return rows.sort(by[sort]);
  }, [items, stage, q, dueOnly, mine, showArchived, sort, user?.uid]);

  /** Drop on a column: Won and Lost need details, so they open the dialog; other stages move straight away. */
  async function drop(lead: Lead, to: Stage) {
    setDragId(null); setOverLane(null);
    if (lead.stage === to) return;
    if (to === 'won' || to === 'lost') { setMoving({ lead, to }); return; }
    const before = lead.stage;
    setItems((xs) => (xs ?? []).map((l) => (l.id === lead.id ? { ...l, stage: to } : l))); // optimistic
    try { await changeStage(lead, { to }, user!.uid); toast(`${lead.name} moved to ${STAGE_LABEL[to]}`); }
    catch { setItems((xs) => (xs ?? []).map((l) => (l.id === lead.id ? { ...l, stage: before } : l))); toast('That move was refused. You may not have permission.', 'error'); }
  }

  const total = items?.length ?? 0;
  return (
    <>
      <PageHeader title="Leads" sub={items ? `${shown.length} of ${total} loaded${done ? '' : ', more available'}` : undefined}
        actions={<><button className="btn" onClick={exportCsv} disabled={exporting} title="Download all leads as a spreadsheet (CSV)"><Icon name="download" size={16} />{exporting ? 'Exporting…' : 'Export CSV'}</button>
          <Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link></>} />
      <div className="toolbar">
        <div className="search"><Icon name="search" size={16} /><input placeholder="Filter by name, phone or company" aria-label="Filter by name, phone or company" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button className={`btn filters-toggle${filtersOpen ? ' on' : ''}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <Icon name="list" size={16} />Filters{(mine ? 1 : 0) + (dueOnly ? 1 : 0) + (showArchived ? 1 : 0) + (stage ? 1 : 0) + (sort !== 'updated' ? 1 : 0) > 0
            && <span className="n">{(mine ? 1 : 0) + (dueOnly ? 1 : 0) + (showArchived ? 1 : 0) + (stage ? 1 : 0) + (sort !== 'updated' ? 1 : 0)}</span>}</button>
        <div className={`filters${filtersOpen ? ' open' : ''}`}>
        {view === 'list' && <select style={{ width: 170 }} value={stage} onChange={(e) => setStage(e.target.value as Stage | '')} aria-label="Stage">
          <option value="">All stages</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>}
        <select style={{ width: 190 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort leads">{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className={`chip-toggle${mine ? ' on' : ''}`} onClick={() => setMine(!mine)} aria-pressed={mine}><Icon name="users" size={15} />My leads</button>
        <button className={`chip-toggle${dueOnly ? ' on' : ''}`} onClick={() => setDueOnly(!dueOnly)} aria-pressed={dueOnly}><Icon name="clock" size={15} />Follow-up due</button>
        {admin && <button className={`chip-toggle${showArchived ? ' on' : ''}`} onClick={() => setShowArchived(!showArchived)} aria-pressed={showArchived}><Icon name="box" size={15} />Archived</button>}
        <span className="grow" />
        <div className="seg" role="group" aria-label="View">
          <button className={view === 'board' ? 'on' : ''} aria-pressed={view === 'board'} onClick={() => setView('board')}><Icon name="board" size={15} />Board</button>
          <button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}><Icon name="list" size={15} />List</button>
        </div>
        <button className="btn btn-ghost" onClick={load} title="Reload from the database"><Icon name="refresh" size={15} />Refresh</button>
        </div>
      </div>
      <Alert>{err}</Alert>
      {!items && !err && <Loading />}
      {items && items.length === 0 && <div className="card"><Empty icon="leads" title="No leads yet" text="Add your first enquiry to start the pipeline."
        action={<Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link>} /></div>}
      {items && items.length > 0 && view === 'board' && (
        <>
          <div className="lane-picker" role="group" aria-label="Stage to show">
            {STAGES.map((s) => (
              <button key={s} className={laneOnPhone === s ? 'on' : ''} aria-pressed={laneOnPhone === s} onClick={() => setLaneOnPhone(s)}>
                {STAGE_LABEL[s]}<span>{shown.filter((l) => l.stage === s).length}</span></button>))}
          </div>
          <div className="board">{STAGES.map((s) => {
            const col = shown.filter((l) => l.stage === s);
            const kw = col.reduce((a, l) => a + (l.systemSizeKw ?? 0), 0);
            return (
              <div className={`lane${laneOnPhone === s ? ' on' : ''}${overLane === s && dragId ? ' drop-over' : ''}`} key={s}
                onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverLane(s); } }} onDragLeave={() => setOverLane((o) => (o === s ? null : o))}
                onDrop={(e) => { e.preventDefault(); const lead = (items ?? []).find((l) => l.id === dragId); if (lead) drop(lead, s); }}>
                <div className="lane-head">
                  <div className="title">{STAGE_LABEL[s]}<span>{col.length}</span></div>
                  <div className="kw-total">{kw ? `${Number(kw.toFixed(1))} kW` : 'No size yet'}</div>
                </div>
                {col.map((l) => (
                  <div className={`deal${dragId === l.id ? ' dragging' : ''}${l.archived ? ' archived' : ''}`} key={l.id} draggable
                    onDragStart={(e) => { setDragId(l.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', l.id); }} onDragEnd={() => { setDragId(null); setOverLane(null); }}>
                    <Link className="deal-main" to={`/leads/${l.id}`}>
                      <div className="name">{l.name}</div>
                      {l.companyName && <div className="co">{l.companyName}</div>}
                      <div className="meta">
                        {l.systemSizeKw ? <span className="kw">{l.systemSizeKw} kW</span> : null}
                        {l.city && <span>{l.city}</span>}
                        {s !== 'won' && s !== 'lost' && <DueChip at={l.nextFollowUpAt} />}
                        {l.archived && <span className="tag">Archived</span>}
                      </div>
                    </Link>
                    <div className="deal-foot">
                      <a className="deal-act" href={`tel:${l.phone}`} aria-label={`Call ${l.name}`} title="Call"><Icon name="phone" size={15} /><span>Call</span></a>
                      <button className="deal-act" onClick={() => setMoving({ lead: l })} aria-label={`Move ${l.name} to another stage`} title="Move to another stage"><Icon name="stage" size={15} /><span>Move</span></button>
                      {l.assignedTo && users[l.assignedTo] && <span className="assignee" title={`Assigned to ${users[l.assignedTo].displayName}`}>{initials(users[l.assignedTo].displayName)}</span>}
                    </div>
                  </div>))}
                {!col.length && <div className="lane-empty">{dragId ? 'Drop here to move' : 'No leads in this stage.'}</div>}
              </div>);
          })}</div>
          <p className="subtle" style={{ marginTop: 8, fontSize: 13.5 }}>Drag a card to another column to change its stage, or use the Move button on the card.</p>
        </>)}
      {items && items.length > 0 && view === 'list' && (
        <div className="card"><div className="table-wrap"><table className="table stack">
          <thead><tr><th>Lead</th><th>Phone</th><th>Stage</th><th>Assigned to</th><th className="r">Size</th><th>Next follow-up</th><th>Updated</th></tr></thead>
          <tbody>{shown.map((l) => (<tr key={l.id}>
            <td className="cell-main"><Link className="primary" to={`/leads/${l.id}`}>{l.name}</Link>{l.archived && <span className="tag" style={{ marginLeft: 8 }}>Archived</span>}<div className="secondary">{l.companyName ?? l.city ?? ''}</div></td>
            <td className="num" data-label="Phone"><a href={`tel:${l.phone}`}>{l.phone}</a></td><td data-label="Stage"><StageBadge stage={l.stage} /></td>
            <td data-label="Assigned to">{l.assignedTo && users[l.assignedTo] ? <span className="person"><Avatar name={users[l.assignedTo].displayName} />{users[l.assignedTo].displayName.split(' ')[0]}</span> : <span className="subtle">Unassigned</span>}</td>
            <td className="r" data-label="Size">{l.systemSizeKw ? `${l.systemSizeKw} kW` : '—'}</td>
            <td data-label="Next follow-up">{l.nextFollowUpAt ? <DueChip at={l.nextFollowUpAt} /> : <span className="subtle">—</span>}</td>
            <td className="muted" data-label="Updated">{fmtDate(l.updatedAt, false)}</td></tr>))}</tbody></table></div>
          {!shown.length && <Empty icon="search" title="No matches" text="Try a different search or filter, or load more leads below." />}</div>)}
      {items && items.length > 0 && !done && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
          <button className="btn" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Load more leads'}</button></div>)}
      {moving && <MoveStageDialog lead={moving.lead} initialTo={moving.to} onClose={() => setMoving(null)}
        onMoved={(to) => setItems((xs) => (xs ?? []).map((l) => (l.id === moving.lead.id ? { ...l, stage: to } : l)))} />}
    </>
  );
}
