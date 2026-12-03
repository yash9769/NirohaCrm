import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useUsers } from '../../firebase/data';
import { formatINR } from '../../domain/money';
import type { Interaction, InteractionType, Lead, Quotation } from '../../domain/types';
import { Icon, type IconName } from '../../components/Icon';
import { Alert, Avatar, Card, Empty, Loading, PageHeader, QuoteBadge, StageBadge } from '../../components/ui';
import { addInteraction, fetchInteractions } from '../leads/api';
import { Timeline } from '../leads/Timeline';
import { fetchQuotationsFor } from '../quotations/api';
import { fetchCustomer, fetchLeadsOfCustomer, type CustomerDoc } from './api';

const LOGGABLE: [InteractionType, string, IconName][] = [['call', 'Call', 'phone'], ['whatsapp', 'WhatsApp', 'chat'], ['email', 'Email', 'mail'], ['meeting', 'Meeting', 'users'], ['note', 'Note', 'note']];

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
    } catch { setErr('Could not load this customer.'); setC(null); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function log(e: FormEvent) {
    e.preventDefault(); setErr('');
    try { await addInteraction({ customerId: id }, type, body, user!.uid); setBody(''); await load(); }
    catch { setErr('Could not save the entry.'); }
  }
  if (c === undefined) return <Loading />;
  if (c === null) return <><Alert>{err}</Alert><Empty icon="customers" title="Customer not found" /></>;
  const title = c.companyName ?? c.name;
  return (
    <>
      <PageHeader back={{ to: '/customers', label: 'Customers' }} title={title}
        badge={<span className={`badge plain ${c.type === 'company' ? 't-b2b' : 't-b2c'}`}>{c.type === 'company' ? 'B2B' : 'B2C'}</span>}
        sub={c.companyName ? `Contact: ${c.name}` : c.city}
        actions={<><Link className="btn" to={`/customers/${id}/edit`}><Icon name="edit" size={16} />Edit</Link>
          <Link className="btn btn-primary" to={`/quotations/new?customerId=${id}`}><Icon name="quote" size={16} />Create quotation</Link></>} />
      <Alert>{err}</Alert>
      <div className="cols">
        <div className="stack">
          <Card title="Details">
            <div className="kv">
              <div><span>Phone</span><b><a href={`tel:${c.phone}`}>{c.phone}</a></b></div>
              <div><span>Email</span><b>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : '—'}</b></div>
              <div className="full"><span>Address</span><b>{[c.address, c.city, c.pincode].filter(Boolean).join(', ') || '—'}</b></div>
              <div><span>GSTIN</span><b className="num">{c.gstin ?? '—'}</b></div>
              <div><span>PAN</span><b className="num">{c.pan ?? '—'}</b></div>
              {c.notes && <div className="full"><span>Notes</span><div className="note">{c.notes}</div></div>}
            </div>
          </Card>
          {c.contacts && c.contacts.length > 0 && <Card title="Contact persons">
            <ul className="list">{c.contacts.map((p, i) => (
              <li key={i}><div className="person"><Avatar name={p.name} /><div><b>{p.name}</b><div className="subtle">{p.designation}</div></div></div>
                <div className="r muted">{p.phone && <div>{p.phone}</div>}{p.email && <div>{p.email}</div>}</div></li>))}</ul>
          </Card>}
          <Card title="Communication history" sub="Calls, messages and documents with this customer">
            <form className="composer" onSubmit={log} aria-label="Log communication">
              <div className="types" role="group">{LOGGABLE.map(([t, label, icon]) => (
                <button type="button" key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)} aria-pressed={type === t}><Icon name={icon} size={14} />{label}</button>))}</div>
              <textarea rows={2} placeholder="What was discussed?" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} aria-label="Details" />
              <div className="row"><button className="btn btn-primary btn-sm">Log communication</button></div>
            </form>
            <Timeline items={items} users={users} />
          </Card>
        </div>
        <div className="stack sticky">
          <Card title="Quotations" actions={<Link className="btn btn-sm" to={`/quotations/new?customerId=${id}`}><Icon name="plus" size={14} />New</Link>}>
            {quotes.length ? <ul className="list">{quotes.map((x) => (
              <li key={x.id}><Link to={`/quotations/${x.id}`}><b>{x.number ?? 'Draft'}</b></Link><span className="num">{formatINR(x.totals.grandTotal)}</span><QuoteBadge status={x.status} /></li>))}</ul>
              : <p className="muted">No quotations yet.</p>}
          </Card>
          <Card title="Leads">
            {leads.length ? <ul className="list">{leads.map((l) => (
              <li key={l.id}><Link to={`/leads/${l.id}`}>{l.name}{l.systemSizeKw ? ` · ${l.systemSizeKw} kW` : ''}</Link><StageBadge stage={l.stage} /></li>))}</ul>
              : <p className="muted">No linked leads.</p>}
          </Card>
          <Card title="Bills"><p className="muted">Bills will appear here once billing is set up.</p></Card>
        </div>
      </div>
    </>
  );
}
