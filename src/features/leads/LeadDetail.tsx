import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, useUsers } from '../../firebase/data';
import { formatINR, rupeesToPaise } from '../../domain/money';
import { STAGES, STAGE_LABEL, type Interaction, type InteractionType, type Lead, type Quotation, type Stage } from '../../domain/types';
import { Icon, type IconName } from '../../components/Icon';
import { Alert, DueChip, Loading, PageHeader, QuoteBadge, Empty } from '../../components/ui';
import { convertLead } from '../customers/api';
import { fetchQuotationsFor } from '../quotations/api';
import { addInteraction, assignLead, changeStage, fetchInteractions, fetchLead, setFollowUp, setLeadArchived } from './api';
import { Timeline } from './Timeline';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/Confirm';

const PATH: Stage[] = ['new_lead', 'contacted', 'site_visit', 'quotation_sent', 'negotiation', 'won'];
const LOGGABLE: [InteractionType, string, IconName][] = [
  ['call', 'Call', 'phone'], ['whatsapp', 'WhatsApp', 'chat'], ['email', 'Email', 'mail'], ['meeting', 'Meeting', 'users'],
  ['site_visit', 'Site visit', 'pin'], ['note', 'Note', 'note'],
];
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
/** Sensible default for "Move to": the next step along the pipeline. */
function nextStage(s: Stage): Stage {
  const i = PATH.indexOf(s);
  return i >= 0 && i < PATH.length - 1 ? PATH[i + 1] : s === 'won' ? 'lost' : 'contacted';
}

function Stepper({ stage }: { stage: Stage }) {
  const cur = stage === 'lost' ? -1 : PATH.indexOf(stage);
  return (
    <div className="stepper" aria-label="Pipeline progress">
      {PATH.map((s, i) => (
        <div key={s} style={{ display: 'contents' }}>
          {i > 0 && <span className={`step-line${i <= cur ? ' done' : ''}`} />}
          <span className={`step${i < cur || (stage === 'won' && i === cur) ? ' done' : i === cur ? ' current' : ''}`}>
            <span className="bullet">{i < cur || stage === 'won' && i === cur ? <Icon name="check" size={13} stroke={3} /> : i + 1}</span>{STAGE_LABEL[s]}
          </span>
        </div>))}
    </div>
  );
}

export function LeadDetail() {
  const { id = '' } = useParams();
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const users = useUsers();
  const [lead, setLead] = useState<Lead | null | undefined>(undefined);
  const [items, setItems] = useState<Interaction[]>([]);
  const [quotes, setQuotes] = useState<Quotation[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [l, i, q] = await Promise.all([fetchLead(id), fetchInteractions('leadId', id), fetchQuotationsFor('leadId', id).catch(() => [])]);
      setLead(l); setItems(i); setQuotes(q);
    } catch { setErr('Could not load this lead.'); setLead(null); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const [to, setTo] = useState<Stage>('contacted');
  const [note, setNote] = useState(''); const [lostReason, setLostReason] = useState(''); const [wonVal, setWonVal] = useState('');
  const [type, setType] = useState<InteractionType>('call'); const [body, setBody] = useState('');
  const [visitAt, setVisitAt] = useState(toLocalInput(new Date())); const [outcome, setOutcome] = useState('');
  const [fu, setFu] = useState(''); const [fuNote, setFuNote] = useState('');
  useEffect(() => { if (lead) setTo(nextStage(lead.stage)); }, [lead?.stage]); // eslint-disable-line react-hooks/exhaustive-deps

  const toast = useToast();
  const ask = useConfirm();
  async function run(fn: () => Promise<void>, done?: string) {
    setErr(''); setBusy(true);
    try { await fn(); await load(); if (done) toast(done); } catch { setErr('Action failed. You may not have permission, or a field is invalid.'); toast('That didn\u2019t save. Check the fields and try again.', 'error'); }
    setBusy(false);
  }
  const doStage = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await changeStage(lead!, { to, note: note || undefined, lostReason: lostReason || undefined,
      wonValuePaise: to === 'won' ? rupeesToPaise(wonVal) : undefined }, user!.uid);
    setNote(''); setLostReason(''); setWonVal('');
  }, `Moved to ${STAGE_LABEL[to]}`); };
  const doLog = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await addInteraction({ leadId: id, customerId: lead?.customerId }, type, body, user!.uid,
      type === 'site_visit' ? { visitAt: new Date(visitAt), outcome: outcome || undefined } : {});
    setBody(''); setOutcome('');
  }, `${LOGGABLE.find(([t]) => t === type)?.[1]} saved to the history`); };
  const doFollow = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await setFollowUp(id, fu ? new Date(fu) : null, fuNote); setFu(''); setFuNote('');
  }, fu ? 'Follow-up scheduled' : 'Follow-up cleared'); };

  if (lead === undefined) return <Loading />;
  if (lead === null) return <><Alert>{err}</Alert><Empty icon="leads" title="Lead not found" action={<Link className="btn" to="/leads">Back to leads</Link>} /></>;
  return (
    <>
      <PageHeader back={{ to: '/leads', label: 'All leads' }} title={lead.name}
        sub={<>{lead.companyName && <span>{lead.companyName}</span>}{lead.city && <span>{lead.city}</span>}{lead.source && <span>Came via {lead.source.toLowerCase()}</span>}</>}
        actions={<>
          <a className="btn" href={`tel:${lead.phone}`}><Icon name="phone" size={16} />Call</a>
          {lead.customerId
            ? <Link className="btn" to={`/customers/${lead.customerId}`}><Icon name="customers" size={16} />View customer</Link>
            : <button className="btn" disabled={busy} onClick={() => run(async () => { await convertLead(lead, user!.uid); }, 'Customer created from this lead')}><Icon name="customers" size={16} />Convert to customer</button>}
          <Link className="btn" to={`/leads/${id}/edit`}><Icon name="edit" size={16} />Edit</Link>
          {admin && <button className={`btn${lead.archived ? '' : ' btn-danger'}`} disabled={busy}
            onClick={async () => { if (lead.archived || await ask({ title: 'Archive this lead?', text: 'It disappears from the lists and the dashboard. Its history is kept and you can restore it any time.', confirmLabel: 'Archive lead', danger: true })) run(() => setLeadArchived(id, !lead.archived), lead.archived ? 'Lead restored' : 'Lead archived'); }}>
            <Icon name="box" size={16} />{lead.archived ? 'Restore' : 'Archive'}</button>}
          <Link className="btn btn-primary" to={`/quotations/new?leadId=${id}`}><Icon name="quote" size={16} />Create quotation</Link>
        </>} />
      <Alert>{err}</Alert>
      {lead.archived && <div className="banner lost"><Icon name="box" size={16} />This lead is archived and hidden from the lists{admin ? '. Use Restore to bring it back.' : '.'}</div>}
      {lead.stage === 'lost' && <div className="banner lost"><Icon name="x" size={16} />Lost{lead.lostReason ? `: ${lead.lostReason}` : ''}</div>}
      {lead.stage === 'won' && lead.wonValue != null && <div className="banner won"><Icon name="check" size={16} />Won for {formatINR(lead.wonValue)}{lead.wonAt ? ` on ${fmtDate(lead.wonAt, false)}` : ''}</div>}
      <Stepper stage={lead.stage} />
      <div className="detail-grid">
          <dl className="kv area-facts">
            <div><dt>Phone</dt><dd><a href={`tel:${lead.phone}`}>{lead.phone}</a></dd></div>
            <div><dt>Email</dt><dd>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : 'Not given'}</dd></div>
            <div><dt>System size</dt><dd>{lead.systemSizeKw ? <span className="kw">{lead.systemSizeKw} kW</span> : 'Not known yet'}</dd></div>
            <div><dt>Customer type</dt><dd>{lead.customerType === 'company' ? 'Company or society' : 'Home owner'}</dd></div>
            <div className="full"><dt>Site address</dt><dd>{[lead.address, lead.city].filter(Boolean).join(', ') || 'Not given'}</dd></div>
            <div><dt>Added</dt><dd>{fmtDate(lead.createdAt, false)} by {users[lead.createdBy]?.displayName ?? 'someone'}</dd></div>
            <div><dt>Last updated</dt><dd>{fmtDate(lead.updatedAt)}</dd></div>
            {lead.notes && <div className="full"><dt>Notes</dt><dd className="note">{lead.notes}</dd></div>}
          </dl>
          <aside className="panel sticky area-panel" aria-label="Lead actions">
          <section>
            <h3>Assigned to</h3>
            <select value={lead.assignedTo ?? ''} aria-label="Assigned to" disabled={busy}
              onChange={(e) => { const v = e.target.value; run(() => assignLead(id, v || null, users[v]?.displayName ?? '', user!.uid), v ? `Assigned to ${users[v]?.displayName}` : 'Assignment removed'); }}>
              <option value="">Unassigned</option>
              {Object.entries(users).filter(([, u]) => u.active).map(([uid, u]) => <option key={uid} value={uid}>{u.displayName}{uid === user?.uid ? ' (you)' : ''}</option>)}
            </select>
          </section>
          <section>
            <h3>Move stage</h3>
            <form onSubmit={doStage} style={{ display: 'grid', gap: 10 }} aria-label="Move stage">
              <select value={to} onChange={(e) => setTo(e.target.value as Stage)} aria-label="New stage">
                {STAGES.filter((s) => s !== lead.stage).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
              {to === 'lost' && <input placeholder="Why was it lost? (required)" aria-label="Reason lost" value={lostReason} onChange={(e) => setLostReason(e.target.value)} required />}
              {to === 'won' && <input placeholder="Order value in ₹ (required)" inputMode="decimal" value={wonVal} onChange={(e) => setWonVal(e.target.value)} required aria-label="Won value" />}
              <input placeholder="Note (optional)" aria-label="Note about this stage change" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-primary" disabled={busy}>Move to {STAGE_LABEL[to]}</button>
            </form>
          </section>
          <section>
            <h3>Next follow-up</h3>
            {lead.nextFollowUpAt
              ? <div style={{ marginBottom: 12 }}><DueChip at={lead.nextFollowUpAt} /><div className="muted" style={{ fontSize: 14 }}>{fmtDate(lead.nextFollowUpAt)}</div>
                {lead.nextFollowUpNote && <p style={{ marginTop: 4 }}>{lead.nextFollowUpNote}</p>}</div>
              : <p className="muted" style={{ marginBottom: 12 }}>None scheduled.</p>}
            <form onSubmit={doFollow} style={{ display: 'grid', gap: 10 }} aria-label="Follow-up">
              <div className="quick" role="group" aria-label="Quick dates">
                {([['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]] as const).map(([label, days]) => (
                  <button type="button" key={label} className="deal-act" onClick={() => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(10, 0, 0, 0); setFu(toLocalInput(d)); }}>{label}</button>))}
              </div>
              <input type="datetime-local" value={fu} onChange={(e) => setFu(e.target.value)} aria-label="Follow-up date and time" />
              <input placeholder="What to follow up on" value={fuNote} onChange={(e) => setFuNote(e.target.value)} aria-label="Follow-up note" />
              <button className="btn" disabled={busy || (!fu && !lead.nextFollowUpAt)}>{fu ? 'Schedule follow-up' : 'Clear follow-up'}</button>
            </form>
          </section>
          <section>
            <h3>Quotations <Link className="btn btn-sm btn-ghost" to={`/quotations/new?leadId=${id}`}><Icon name="plus" size={14} />New</Link></h3>
            {quotes.length ? <ul className="list">{quotes.map((q) => (
              <li key={q.id}><Link to={`/quotations/${q.id}`}><b>{q.number ?? 'Draft'}</b></Link><span className="num">{formatINR(q.totals.grandTotal)}</span><QuoteBadge status={q.status} /></li>))}</ul>
              : <p className="muted">No quotations yet.</p>}
          </section>
        </aside>
          <section className="section area-activity" aria-labelledby="act-h">
            <div className="section-head"><h2 id="act-h">Activity</h2><span className="sub">Newest first</span></div>
            <form className="composer" onSubmit={doLog} aria-label="Log interaction">
              <div className="types" role="group" aria-label="Interaction type">
                {LOGGABLE.map(([t, label, icon]) => (
                  <button type="button" key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)} aria-pressed={type === t}><Icon name={icon} size={14} />{label}</button>))}
              </div>
              {type === 'site_visit' && <div className="form-grid">
                <label className="field">Visit date and time<input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} /></label>
                <label className="field">Outcome<input placeholder="For example: roof suits 5 kW, no shadow" value={outcome} onChange={(e) => setOutcome(e.target.value)} /></label></div>}
              <textarea rows={2} placeholder={type === 'site_visit' ? 'What did you find on site?' : 'What was said or agreed?'} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} aria-label="Details" />
              <div className="row"><button className="btn btn-primary btn-sm" disabled={busy}>Save {LOGGABLE.find(([t]) => t === type)?.[1].toLowerCase()}</button></div>
            </form>
            <Timeline items={items} users={users} />
          </section>
      </div>
    </>
  );
}
