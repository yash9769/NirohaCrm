import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, useUsers } from '../../firebase/data';
import { formatINR, rupeesToPaise } from '../../domain/money';
import { STAGES, STAGE_LABEL, type Interaction, type InteractionType, type Lead, type Quotation, type Stage } from '../../domain/types';
import { Icon, type IconName } from '../../components/Icon';
import { Alert, Card, DueChip, Loading, PageHeader, QuoteBadge, StageBadge, Empty } from '../../components/ui';
import { convertLead } from '../customers/api';
import { fetchQuotationsFor } from '../quotations/api';
import { addInteraction, changeStage, fetchInteractions, fetchLead, setFollowUp } from './api';
import { Timeline } from './Timeline';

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
  const { user } = useAuth();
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

  async function run(fn: () => Promise<void>) {
    setErr(''); setBusy(true);
    try { await fn(); await load(); } catch { setErr('Action failed. You may not have permission, or a field is invalid.'); }
    setBusy(false);
  }
  const doStage = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await changeStage(lead!, { to, note: note || undefined, lostReason: lostReason || undefined,
      wonValuePaise: to === 'won' ? rupeesToPaise(wonVal) : undefined }, user!.uid);
    setNote(''); setLostReason(''); setWonVal('');
  }); };
  const doLog = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await addInteraction({ leadId: id, customerId: lead?.customerId }, type, body, user!.uid,
      type === 'site_visit' ? { visitAt: new Date(visitAt), outcome: outcome || undefined } : {});
    setBody(''); setOutcome('');
  }); };
  const doFollow = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await setFollowUp(id, fu ? new Date(fu) : null, fuNote); setFu(''); setFuNote('');
  }); };

  if (lead === undefined) return <Loading />;
  if (lead === null) return <><Alert>{err}</Alert><Empty icon="leads" title="Lead not found" action={<Link className="btn" to="/leads">Back to leads</Link>} /></>;
  return (
    <>
      <PageHeader back={{ to: '/leads', label: 'Leads' }} title={lead.name} badge={<StageBadge stage={lead.stage} />}
        sub={[lead.companyName, lead.city, lead.source && `via ${lead.source}`].filter(Boolean).join(' · ')}
        actions={<>
          {lead.customerId
            ? <Link className="btn" to={`/customers/${lead.customerId}`}><Icon name="customers" size={16} />View customer</Link>
            : <button className="btn" disabled={busy} onClick={() => run(async () => { await convertLead(lead, user!.uid); })}><Icon name="customers" size={16} />Convert to customer</button>}
          <Link className="btn" to={`/leads/${id}/edit`}><Icon name="edit" size={16} />Edit</Link>
          <Link className="btn btn-primary" to={`/quotations/new?leadId=${id}`}><Icon name="quote" size={16} />Create quotation</Link>
        </>} />
      <Alert>{err}</Alert>
      <div className="card" style={{ marginBottom: 18 }}>
        {lead.stage === 'lost' && <div className="lost-banner"><Icon name="x" size={16} />Lost{lead.lostReason ? ` — ${lead.lostReason}` : ''}</div>}
        {lead.stage === 'won' && lead.wonValue != null && <div className="alert ok" style={{ margin: '14px 20px 0' }}><Icon name="check" size={17} /><div>Won for <b>{formatINR(lead.wonValue)}</b>{lead.wonAt ? ` on ${fmtDate(lead.wonAt, false)}` : ''}</div></div>}
        <Stepper stage={lead.stage} />
      </div>
      <div className="cols">
        <div className="stack">
          <Card title="Details">
            <div className="kv">
              <div><span>Phone</span><b><a href={`tel:${lead.phone}`}>{lead.phone}</a></b></div>
              <div><span>Email</span><b>{lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : '—'}</b></div>
              <div><span>System size</span><b>{lead.systemSizeKw ? `${lead.systemSizeKw} kW` : '—'}</b></div>
              <div><span>Type</span><b>{lead.customerType === 'company' ? 'Company / society' : 'Individual'}</b></div>
              <div className="full"><span>Address</span><b>{[lead.address, lead.city].filter(Boolean).join(', ') || '—'}</b></div>
              <div><span>Created</span><b>{fmtDate(lead.createdAt, false)} by {users[lead.createdBy]?.displayName ?? '—'}</b></div>
              <div><span>Last updated</span><b>{fmtDate(lead.updatedAt)}</b></div>
              {lead.notes && <div className="full"><span>Notes</span><div className="note">{lead.notes}</div></div>}
            </div>
          </Card>
          <Card title="Activity" sub="Every call, visit and stage change, newest first">
            <form className="composer" onSubmit={doLog} aria-label="Log interaction">
              <div className="types" role="group" aria-label="Interaction type">
                {LOGGABLE.map(([t, label, icon]) => (
                  <button type="button" key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)} aria-pressed={type === t}><Icon name={icon} size={14} />{label}</button>))}
              </div>
              {type === 'site_visit' && <div className="form-grid">
                <label className="field">Visit date and time<input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} /></label>
                <label className="field">Outcome<input placeholder="e.g. roof suitable, 5 kW" value={outcome} onChange={(e) => setOutcome(e.target.value)} /></label></div>}
              <textarea rows={2} placeholder={type === 'site_visit' ? 'What did you find on site?' : 'What happened?'} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} aria-label="Details" />
              <div className="row"><button className="btn btn-primary btn-sm" disabled={busy}>Log {LOGGABLE.find(([t]) => t === type)?.[1].toLowerCase()}</button></div>
            </form>
            <Timeline items={items} users={users} />
          </Card>
        </div>
        <div className="stack sticky">
          <Card title="Move stage">
            <form onSubmit={doStage} style={{ display: 'grid', gap: 10 }} aria-label="Move stage">
              <select value={to} onChange={(e) => setTo(e.target.value as Stage)} aria-label="New stage">
                {STAGES.filter((s) => s !== lead.stage).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
              {to === 'lost' && <input placeholder="Reason lost (required)" value={lostReason} onChange={(e) => setLostReason(e.target.value)} required />}
              {to === 'won' && <input placeholder="Won value in ₹ (required)" inputMode="decimal" value={wonVal} onChange={(e) => setWonVal(e.target.value)} required />}
              <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="btn btn-primary" disabled={busy}>Move to {STAGE_LABEL[to]}</button>
            </form>
          </Card>
          <Card title="Follow-up">
            {lead.nextFollowUpAt
              ? <div style={{ marginBottom: 12 }}><DueChip at={lead.nextFollowUpAt} /> <span className="muted">{fmtDate(lead.nextFollowUpAt)}</span>
                {lead.nextFollowUpNote && <p style={{ marginTop: 6 }}>{lead.nextFollowUpNote}</p>}</div>
              : <p className="muted" style={{ marginBottom: 12 }}>No follow-up scheduled.</p>}
            <form onSubmit={doFollow} style={{ display: 'grid', gap: 10 }} aria-label="Follow-up">
              <input type="datetime-local" value={fu} onChange={(e) => setFu(e.target.value)} aria-label="Follow-up date and time" />
              <input placeholder="What to follow up on" value={fuNote} onChange={(e) => setFuNote(e.target.value)} />
              <button className="btn" disabled={busy || (!fu && !lead.nextFollowUpAt)}>{fu ? 'Schedule follow-up' : 'Clear follow-up'}</button>
            </form>
          </Card>
          <Card title="Quotations" actions={<Link className="btn btn-sm" to={`/quotations/new?leadId=${id}`}><Icon name="plus" size={14} />New</Link>}>
            {quotes.length ? <ul className="list">{quotes.map((q) => (
              <li key={q.id}><Link to={`/quotations/${q.id}`}><b>{q.number ?? 'Draft'}</b></Link><span className="num">{formatINR(q.totals.grandTotal)}</span><QuoteBadge status={q.status} /></li>))}</ul>
              : <p className="muted">No quotations yet.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
