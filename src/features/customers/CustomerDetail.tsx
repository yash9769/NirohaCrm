import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useUsers } from '../../firebase/data';
import { formatINR } from '../../domain/money';
import type { Interaction, InteractionType, Lead, Quotation } from '../../domain/types';
import { Icon, type IconName } from '../../components/Icon';
import { Alert, Avatar, Empty, Loading, PageHeader, QuoteBadge, StageBadge } from '../../components/ui';
import { addInteraction, fetchInteractions } from '../leads/api';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/Confirm';
import { Timeline } from '../leads/Timeline';
import { fetchQuotationsFor } from '../quotations/api';
import { fetchCustomer, fetchLeadsOfCustomer, setCustomerArchived, type CustomerDoc } from './api';

const LOGGABLE: [InteractionType, string, IconName][] = [['call', 'Call', 'phone'], ['whatsapp', 'WhatsApp', 'chat'], ['email', 'Email', 'mail'], ['meeting', 'Meeting', 'users'], ['note', 'Note', 'note']];

export function CustomerDetail() {
  const { id = '' } = useParams();
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const toast = useToast();
  const ask = useConfirm();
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
      <PageHeader back={{ to: '/customers', label: 'All customers' }} title={title}
        sub={<><span>{c.type === 'company' ? 'Company or society' : 'Individual'}</span>{c.companyName && <span>Contact: {c.name}</span>}{c.city && <span>{c.city}</span>}</>}
        actions={<><a className="btn" href={`tel:${c.phone}`}><Icon name="phone" size={16} />Call</a><Link className="btn" to={`/customers/${id}/edit`}><Icon name="edit" size={16} />Edit</Link>
          {admin && <button className={`btn${c.archived ? '' : ' btn-danger'}`}
            onClick={async () => { if (!c.archived && !(await ask({ title: 'Archive this customer?', text: 'They disappear from the lists. Their history and quotations are kept and you can restore them.', confirmLabel: 'Archive customer', danger: true }))) return;
              try { await setCustomerArchived(id, !c.archived); toast(c.archived ? 'Customer restored' : 'Customer archived'); await load(); } catch { toast('That was refused.', 'error'); } }}>
            <Icon name="box" size={16} />{c.archived ? 'Restore' : 'Archive'}</button>}
          <Link className="btn btn-primary" to={`/quotations/new?customerId=${id}`}><Icon name="quote" size={16} />Create quotation</Link></>} />
      <Alert>{err}</Alert>
      {c.archived && <div className="banner lost"><Icon name="box" size={16} />This customer is archived and hidden from the lists.</div>}
      <div className="detail-grid">
          <div className="stack area-facts">
          <dl className="kv">
            <div><dt>Phone</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></div>
            <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : 'Not given'}</dd></div>
            <div className="full"><dt>Address</dt><dd>{[c.address, c.city, c.pincode].filter(Boolean).join(', ') || 'Not given'}</dd></div>
            <div><dt>GSTIN</dt><dd className="num">{c.gstin ?? 'Not given'}</dd></div>
            <div><dt>PAN</dt><dd className="num">{c.pan ?? 'Not given'}</dd></div>
            {c.notes && <div className="full"><dt>Notes</dt><dd className="note">{c.notes}</dd></div>}
          </dl>
          {c.contacts && c.contacts.length > 0 && <section className="section" aria-labelledby="cp-h">
            <div className="section-head"><h2 id="cp-h">Contact persons</h2></div>
            <ul className="list">{c.contacts.map((p, i) => (
              <li key={i}><div className="person"><Avatar name={p.name} /><div><b>{p.name}</b>{p.designation && <div className="subtle">{p.designation}</div>}</div></div>
                <div className="r muted">{p.phone && <div><a className="contact-link" href={`tel:${p.phone}`}>{p.phone}</a></div>}{p.email && <div>{p.email}</div>}</div></li>))}</ul>
          </section>}
          </div>
          <aside className="panel sticky area-panel" aria-label="Linked records">
          <section>
            <h3>Quotations <Link className="btn btn-sm btn-ghost" to={`/quotations/new?customerId=${id}`}><Icon name="plus" size={14} />New</Link></h3>
            {quotes.length ? <ul className="list">{quotes.map((x) => (
              <li key={x.id}><Link to={`/quotations/${x.id}`}><b>{x.number ?? 'Draft'}</b></Link><span className="num">{formatINR(x.totals.grandTotal)}</span><QuoteBadge status={x.status} /></li>))}</ul>
              : <p className="muted">No quotations yet.</p>}
          </section>
          <section>
            <h3>Leads</h3>
            {leads.length ? <ul className="list">{leads.map((l) => (
              <li key={l.id}><Link to={`/leads/${l.id}`}>{l.name}</Link><StageBadge stage={l.stage} /></li>))}</ul>
              : <p className="muted">No linked leads.</p>}
          </section>
          <section>
            <h3>Bills</h3>
            <p className="muted">Bills will be listed here once billing is switched on.</p>
          </section>
        </aside>
          <section className="section area-activity" aria-labelledby="ch-h">
            <div className="section-head"><h2 id="ch-h">Communication history</h2><span className="sub">Newest first</span></div>
            <form className="composer" onSubmit={log} aria-label="Log communication">
              <div className="types" role="group" aria-label="Communication type">{LOGGABLE.map(([t, label, icon]) => (
                <button type="button" key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)} aria-pressed={type === t}><Icon name={icon} size={14} />{label}</button>))}</div>
              <textarea rows={2} placeholder="What was discussed?" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={5000} aria-label="Details" />
              <div className="row"><button className="btn btn-primary btn-sm">Save {LOGGABLE.find(([t]) => t === type)?.[1].toLowerCase()}</button></div>
            </form>
            <Timeline items={items} users={users} />
          </section>
      </div>
    </>
  );
}
