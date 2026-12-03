import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, useUsers } from '../../firebase/data';
import { formatINR, rupeesToPaise } from '../../domain/money';
import { STAGES, STAGE_LABEL, type Interaction, type InteractionType, type Lead, type Stage } from '../../domain/types';
import { convertLead } from '../customers/api';
import { addInteraction, changeStage, fetchInteractions, fetchLead, setFollowUp } from './api';
import { Timeline } from './Timeline';

const LOGGABLE: InteractionType[] = ['call', 'whatsapp', 'email', 'meeting', 'site_visit', 'note'];
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function LeadDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const users = useUsers();
  const [lead, setLead] = useState<Lead | null | undefined>(undefined);
  const [items, setItems] = useState<Interaction[]>([]);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [l, i] = await Promise.all([fetchLead(id), fetchInteractions('leadId', id)]);
      setLead(l); setItems(i);
    } catch { setErr('Could not load this lead.'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // stage form
  const [to, setTo] = useState<Stage>('contacted');
  const [note, setNote] = useState(''); const [lostReason, setLostReason] = useState(''); const [wonVal, setWonVal] = useState('');
  // log form
  const [type, setType] = useState<InteractionType>('call'); const [body, setBody] = useState('');
  const [visitAt, setVisitAt] = useState(toLocalInput(new Date())); const [outcome, setOutcome] = useState('');
  // follow-up
  const [fu, setFu] = useState(''); const [fuNote, setFuNote] = useState('');

  async function run(fn: () => Promise<void>) {
    setErr('');
    try { await fn(); await load(); } catch { setErr('Action failed. You may not have permission, or a field is invalid.'); }
  }
  const doStage = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await changeStage(lead!, { to, note: note || undefined, lostReason: lostReason || undefined,
      wonValuePaise: to === 'won' ? rupeesToPaise(wonVal) : undefined }, user!.uid);
    setNote(''); setLostReason(''); setWonVal('');
  }); };
  const doLog = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await addInteraction({ leadId: id }, type, body, user!.uid,
      type === 'site_visit' ? { visitAt: new Date(visitAt), outcome: outcome || undefined } : {});
    setBody(''); setOutcome('');
  }); };
  const doFollow = (e: FormEvent) => { e.preventDefault(); return run(async () => {
    await setFollowUp(id, fu ? new Date(fu) : null, fuNote); setFu(''); setFuNote('');
  }); };

  if (lead === undefined) return err ? <p className="error">{err}</p> : <p>Loading…</p>;
  if (lead === null) return <p>Lead not found.</p>;
  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>{lead.name}{lead.companyName ? ` — ${lead.companyName}` : ''}</h2>
        {lead.customerId
          ? <Link to={`/customers/${lead.customerId}`}><button className="secondary">View customer</button></Link>
          : <button className="secondary" onClick={() => run(async () => { await convertLead(lead, user!.uid); })}>Convert to customer</button>}
        <Link to={`/quotations/new?leadId=${id}`}><button className="secondary">Create quotation</button></Link>
        <Link to={`/leads/${id}/edit`}><button className="secondary">Edit</button></Link>
      </div>
      <p><b>{STAGE_LABEL[lead.stage]}</b> · {lead.phone}{lead.email ? ` · ${lead.email}` : ''}{lead.systemSizeKw ? ` · ${lead.systemSizeKw} kW` : ''}
        {lead.source ? ` · via ${lead.source}` : ''}<br />{lead.address} {lead.city}
        {lead.stage === 'won' && lead.wonValue != null && <><br />Won value: <b>{formatINR(lead.wonValue)}</b></>}
        {lead.stage === 'lost' && lead.lostReason && <><br />Lost reason: {lead.lostReason}</>}
        {lead.nextFollowUpAt && <><br />Next follow-up: <b>{fmtDate(lead.nextFollowUpAt)}</b> {lead.nextFollowUpNote}</>}
      </p>
      {lead.notes && <p className="hint">{lead.notes}</p>}
      {err && <p className="error">{err}</p>}
      <div className="grid2">
        <form onSubmit={doStage} className="card" style={{ width: 'auto' }}><h3>Move stage</h3>
          <select value={to} onChange={(e) => setTo(e.target.value as Stage)}>
            {STAGES.filter((s) => s !== lead.stage).map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
          {to === 'lost' && <input placeholder="Reason lost (required)" value={lostReason} onChange={(e) => setLostReason(e.target.value)} required />}
          {to === 'won' && <input placeholder="Won value in ₹ (required)" inputMode="decimal" value={wonVal} onChange={(e) => setWonVal(e.target.value)} required />}
          <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button>Move</button></form>
        <form onSubmit={doLog} className="card" style={{ width: 'auto' }}><h3>Log interaction</h3>
          <select value={type} onChange={(e) => setType(e.target.value as InteractionType)}>
            {LOGGABLE.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}</select>
          {type === 'site_visit' && <>
            <label>Visit date/time<input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} /></label>
            <input placeholder="Outcome (e.g. roof suitable, 5 kW)" value={outcome} onChange={(e) => setOutcome(e.target.value)} /></>}
          <textarea rows={2} placeholder="Details" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} />
          <button>Save</button></form>
        <form onSubmit={doFollow} className="card" style={{ width: 'auto' }}><h3>Follow-up</h3>
          <input type="datetime-local" value={fu} onChange={(e) => setFu(e.target.value)} />
          <input placeholder="What to follow up on" value={fuNote} onChange={(e) => setFuNote(e.target.value)} />
          <button>{fu ? 'Schedule' : 'Clear follow-up'}</button></form>
      </div>
      <h3>History</h3>
      <Timeline items={items} users={users} />
    </section>
  );
}
