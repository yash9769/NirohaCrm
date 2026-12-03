import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useUsers } from '../../firebase/data';
import { STAGE_LABEL, type Interaction, type InteractionType, type Lead } from '../../domain/types';
import { addInteraction, fetchInteractions } from '../leads/api';
import { Timeline } from '../leads/Timeline';
import { fetchQuotationsFor } from '../quotations/api';
import { formatINR } from '../../domain/money';
import type { Quotation } from '../../domain/types';
import { fetchCustomer, fetchLeadsOfCustomer, type CustomerDoc } from './api';

const LOGGABLE: InteractionType[] = ['call', 'whatsapp', 'email', 'meeting', 'note'];

export function CustomerDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const users = useUsers();
  const [c, setC] = useState<CustomerDoc | null | undefined>(undefined);
  const [items, setItems] = useState<Interaction[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [quotes, setQuotes] = useState<Quotation[]>([]);
  const [type, setType] = useState<InteractionType>('call');
  const [body, setBody] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [cu, i, l, qs] = await Promise.all([fetchCustomer(id), fetchInteractions('customerId', id), fetchLeadsOfCustomer(id), fetchQuotationsFor('customerId', id)]);
      setC(cu); setItems(i); setLeads(l); setQuotes(qs);
    } catch { setErr('Could not load this customer.'); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function log(e: FormEvent) {
    e.preventDefault(); setErr('');
    try { await addInteraction({ customerId: id }, type, body, user!.uid); setBody(''); await load(); }
    catch { setErr('Could not save the entry.'); }
  }
  if (c === undefined) return err ? <p className="error">{err}</p> : <p>Loading…</p>;
  if (c === null) return <p>Customer not found.</p>;
  return (
    <section>
      <div className="row-form" style={{ alignItems: 'center' }}>
        <h2 style={{ margin: 0, marginRight: 'auto' }}>{c.name}{c.companyName ? ` — ${c.companyName}` : ''} <small>({c.type === 'company' ? 'B2B' : 'B2C'})</small></h2>
        <Link to={`/customers/${id}/edit`}><button className="secondary">Edit</button></Link>
      </div>
      <p>{c.phone}{c.email ? ` · ${c.email}` : ''}<br />{c.address} {c.city} {c.pincode}
        {c.gstin && <><br />GSTIN: {c.gstin}</>}{c.pan && <> · PAN: {c.pan}</>}</p>
      {c.contacts && c.contacts.length > 0 && <><h3>Contact persons</h3>
        <ul>{c.contacts.map((p, i) => <li key={i}>{p.name}{p.designation ? `, ${p.designation}` : ''} {p.phone} {p.email}</li>)}</ul></>}
      {err && <p className="error">{err}</p>}
      <h3>Leads</h3>
      {leads.length ? <ul>{leads.map((l) => <li key={l.id}><Link to={`/leads/${l.id}`}>{l.name}</Link> — {STAGE_LABEL[l.stage]}</li>)}</ul> : <p className="hint">No linked leads.</p>}
      <h3>Quotations</h3>
      {quotes.length ? <ul>{quotes.map((x) => <li key={x.id}><Link to={`/quotations/${x.id}`}>{x.number ?? 'Draft'}</Link> — {formatINR(x.totals.grandTotal)} ({x.status})</li>)}</ul> : <p className="hint">No quotations yet.</p>}
      <Link to={`/quotations/new?customerId=${id}`}><button className="secondary">Create quotation</button></Link>
      <h3>Bills</h3><p className="hint">Bills will appear here once the billing module is built.</p>
      <form onSubmit={log} className="card" style={{ width: 'min(520px,100%)' }}><h3>Log communication</h3>
        <select value={type} onChange={(e) => setType(e.target.value as InteractionType)}>{LOGGABLE.map((t) => <option key={t}>{t}</option>)}</select>
        <textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} /><button>Save</button></form>
      <h3>Communication history</h3>
      <Timeline items={items} users={users} />
    </section>
  );
}
