import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { formatINR } from '../../domain/money';
import { Icon } from '../../components/Icon';
import { Alert, Avatar, Empty, Loading, PageHeader, QuoteBadge, StageBadge, usePageTitle } from '../../components/ui';
import { searchAll, type SearchResults } from './api';

export function Search() {
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const { profile } = useAuth();
  const [res, setRes] = useState<SearchResults | null>(null);
  const [err, setErr] = useState('');
  usePageTitle(q ? `Search: ${q}` : 'Search');
  useEffect(() => {
    setRes(null); setErr('');
    searchAll(q).then(setRes).catch(() => setErr('The search failed. Check your connection and try again.'));
  }, [q]);

  const leads = (res?.leads ?? []).filter((l) => profile?.role === 'admin' || !l.archived);
  const total = leads.length + (res?.customers.length ?? 0) + (res?.quotations.length ?? 0);
  return (
    <>
      <PageHeader title={q ? `Results for “${q}”` : 'Search'} sub="Matches the start of a name, company, phone number or quotation number across leads, customers and quotations." />
      <Alert>{err}</Alert>
      {q.trim().length < 2 && <Empty icon="search" title="Type at least two characters" text="Use the search box at the top of the page." />}
      {q.trim().length >= 2 && !res && !err && <Loading label="Searching…" />}
      {res && total === 0 && <div className="card"><Empty icon="search" title="Nothing found" text="Try the first letters of the name, or the phone number without spaces. Search matches the start of a word, not the middle." /></div>}
      {res && leads.length > 0 && (
        <section className="panel-card" style={{ marginBottom: 16 }} aria-labelledby="sr-leads">
          <header><div><h2 id="sr-leads">Leads</h2><p className="sub">{leads.length} found</p></div></header>
          <ul className="rows">{leads.map((l) => (
            <li key={l.id}><span className="ava" aria-hidden="true">{l.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
              <span className="t"><b><Link to={`/leads/${l.id}`}>{l.name}</Link></b><span>{[l.companyName, l.phone, l.city].filter(Boolean).join(', ')}</span></span>
              <StageBadge stage={l.stage} /></li>))}</ul>
        </section>)}
      {res && res.customers.length > 0 && (
        <section className="panel-card" style={{ marginBottom: 16 }} aria-labelledby="sr-cust">
          <header><div><h2 id="sr-cust">Customers</h2><p className="sub">{res.customers.length} found</p></div></header>
          <ul className="rows">{res.customers.map((c) => (
            <li key={c.id}><span className="ava" aria-hidden="true"><Avatar name={c.companyName ?? c.name} /></span>
              <span className="t"><b><Link to={`/customers/${c.id}`}>{c.companyName ?? c.name}</Link></b><span>{[c.companyName ? c.name : null, c.phone, c.city].filter(Boolean).join(', ')}</span></span>
              <span className="muted">{c.type === 'company' ? 'Company' : 'Individual'}</span></li>))}</ul>
        </section>)}
      {res && res.quotations.length > 0 && (
        <section className="panel-card" aria-labelledby="sr-q">
          <header><div><h2 id="sr-q">Quotations</h2><p className="sub">{res.quotations.length} found</p></div></header>
          <ul className="rows">{res.quotations.map((r) => (
            <li key={r.id}><span className="ava" aria-hidden="true"><Icon name="quote" size={20} /></span>
              <span className="t"><b><Link to={`/quotations/${r.id}`}>{r.number ?? 'Draft'}</Link></b><span>{r.customerSnapshot.companyName ?? r.customerSnapshot.name}, {formatINR(r.totals.grandTotal)}</span></span>
              <QuoteBadge status={r.status} /></li>))}</ul>
        </section>)}
    </>
  );
}
