import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection, count, getAggregateFromServer, getCountFromServer, getDocs, limit, orderBy, query, sum, Timestamp, where,
} from 'firebase/firestore';
import { db } from '../../firebase/init';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../../components/Icon';
import { Alert, Empty, Loading, StageBadge, usePageTitle } from '../../components/ui';
import { formatINR0 } from '../../domain/money';
import { fmtDate } from '../../firebase/data';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';

/** Indian financial year start (1 April) for a date. */
export function fyStart(d: Date): Date { return new Date(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1, 3, 1); }
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const kwFmt = (n: number) => `${Number(n.toFixed(1)).toLocaleString('en-IN')} kW`;

interface Data {
  stage: Record<Stage, { n: number; kw: number }>;
  quotes: [string, number][]; bills: [string, number][];
  won: Lead[]; due: Lead[];
}

async function monthCounts(col: string, field: string, months: Date[]): Promise<[string, number][]> {
  return Promise.all(months.map(async (m) => {
    const end = new Date(m.getFullYear(), m.getMonth() + 1, 1);
    const s = await getCountFromServer(query(collection(db, col), where(field, '>=', Timestamp.fromDate(m)), where(field, '<', Timestamp.fromDate(end))));
    return [monthKey(m), s.data().count] as [string, number];
  }));
}

export function Dashboard() {
  const { profile } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [run, setRun] = useState(0); // bumping this reloads the data and replays every animation
  useEffect(() => {
    (async () => {
      const now = new Date();
      const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const [aggs, quotes, bills, wonSnap, dueSnap] = await Promise.all([
        // count + kW per stage: aggregation queries cost ~1 read each (index declared in firestore.indexes.json)
        Promise.all(STAGES.map((s) => getAggregateFromServer(query(collection(db, 'leads'), where('stage', '==', s)), { n: count(), kw: sum('systemSizeKw') }))),
        monthCounts('quotations', 'issuedAt', months),
        monthCounts('bills', 'createdAt', months),
        getDocs(query(collection(db, 'leads'), where('wonAt', '>=', Timestamp.fromDate(fyStart(now))), limit(2000))),
        getDocs(query(collection(db, 'leads'), where('nextFollowUpAt', '<', Timestamp.fromDate(endOfToday)), orderBy('nextFollowUpAt'), limit(40))),
      ]);
      setD({
        stage: Object.fromEntries(STAGES.map((s, i) => [s, { n: aggs[i].data().n, kw: aggs[i].data().kw ?? 0 }])) as Data['stage'],
        quotes, bills,
        won: wonSnap.docs.map((x) => ({ id: x.id, ...x.data() }) as Lead).filter((l) => l.stage === 'won' && l.wonValue != null)
          .sort((a, b) => (b.wonAt?.toMillis() ?? 0) - (a.wonAt?.toMillis() ?? 0)),
        due: dueSnap.docs.map((x) => ({ id: x.id, ...x.data() }) as Lead).filter((l) => l.stage !== 'won' && l.stage !== 'lost'),
      });
    })().catch(() => setErr('The dashboard could not load. Check your connection and refresh the page.'));
  }, [run]);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const actions = <div className="actions" style={{ display: 'flex', gap: 8 }}>
    <button className="btn btn-ghost" onClick={() => { setD(null); setRun((n) => n + 1); }} title="Reload the figures and replay the charts"><Icon name="refresh" size={16} />Refresh</button>
    <Link className="btn" to="/quotations/new"><Icon name="quote" size={16} />New quotation</Link>
    <Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link></div>;
  usePageTitle('Dashboard');
  if (err) return <><Alert>{err}</Alert></>;
  if (!d) return <Loading />;

  const open = STAGES.filter((s) => s !== 'won' && s !== 'lost');
  const openN = open.reduce((a, s) => a + d.stage[s].n, 0);
  const openKw = open.reduce((a, s) => a + d.stage[s].kw, 0);
  const wonValue = d.won.reduce((a, l) => a + (l.wonValue ?? 0), 0);
  const wonKw = d.won.reduce((a, l) => a + (l.systemSizeKw ?? 0), 0);
  const mStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const wonMonth = d.won.filter((l) => (l.wonAt?.toMillis() ?? 0) >= mStart).reduce((a, l) => a + (l.wonValue ?? 0), 0);
  const kwMax = Math.max(1, ...STAGES.map((s) => d.stage[s].kw));
  const qMax = Math.max(1, ...d.quotes.map(([, n]) => n));
  const billsTotal = d.bills.reduce((a, [, n]) => a + n, 0);
  const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);

  return (
    <>
      <div className="dash-top">
        <div>
          <p className="dateline">{today}. Hello, {profile?.displayName?.split(' ')[0]}.</p>
          <h1 className="headline">
            {openN === 0 ? 'No open leads in the pipeline yet.'
              : openKw > 0 ? `${kwFmt(openKw)} is in play across ${openN} open lead${openN === 1 ? '' : 's'}.`
                : `${openN} open lead${openN === 1 ? ' is' : 's are'} in the pipeline.`}
          </h1>
          <p className="headline-2">
            {d.won.length
              ? `Won since 1 April: ${formatINR0(wonValue)} from ${d.won.length} system${d.won.length === 1 ? '' : 's'}${wonKw ? ` (${kwFmt(wonKw)})` : ''}. This month: ${formatINR0(wonMonth)}.`
              : 'Nothing won yet this financial year.'}
          </p>
        </div>
        {actions}
      </div>

      <div className="cols-2">
        <section className="section" aria-labelledby="today-h">
          <div className="section-head"><h2 id="today-h">Follow-ups for today</h2><span className="sub">{d.due.length ? `${d.due.length} due` : ''}</span></div>
          {d.due.length ? (
            <ul className="agenda">{d.due.map((l) => {
              const at = l.nextFollowUpAt!.toDate(); const overdue = at < startOfToday;
              return (
                <li key={l.id}>
                  <span className={`when${overdue ? ' overdue' : ''}`}>
                    {overdue ? at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                    <small>{overdue ? 'Overdue' : 'Today'}</small></span>
                  <span className="who"><b>{l.name}</b>{l.companyName && <span className="muted">, {l.companyName}</span>}
                    <div>{l.nextFollowUpNote || <StageBadge stage={l.stage} />}</div></span>
                  <Link className="btn btn-sm" to={`/leads/${l.id}`}>Open lead</Link>
                </li>);
            })}</ul>
          ) : <Empty icon="check" title="Nothing due today" text="Follow-ups you schedule on a lead appear here on the day." />}
        </section>

        <section className="section" aria-labelledby="pipe-h">
          <div className="section-head"><h2 id="pipe-h">Pipeline by stage</h2><span className="sub">System size, with number of leads</span></div>
          <div className="hbars">
            {STAGES.map((s) => (
              <Link to="/leads" className="hbar" key={s} title={`${STAGE_LABEL[s]}: ${kwFmt(d.stage[s].kw)} across ${d.stage[s].n} lead${d.stage[s].n === 1 ? '' : 's'}`}>
                <span className="name">{STAGE_LABEL[s]}</span>
                <span className="track"><span className="fill" style={{ width: `${(d.stage[s].kw / kwMax) * 100}%`, display: d.stage[s].kw ? 'block' : 'none', animationDelay: `${STAGES.indexOf(s) * 70 + 250}ms` }} /></span>
                <span className="val">{kwFmt(d.stage[s].kw)}<small>{d.stage[s].n} lead{d.stage[s].n === 1 ? '' : 's'}</small></span>
              </Link>))}
          </div>
        </section>

        <section className="section" aria-labelledby="q-h">
          <div className="section-head"><h2 id="q-h">Quotations issued</h2><span className="sub">Last six months</span></div>
          {/* the chart is visual only; screen readers get the same numbers as a table */}
          <table className="sr-only"><caption>Quotations issued per month</caption><thead><tr><th>Month</th><th>Quotations</th></tr></thead>
            <tbody>{d.quotes.map(([m, n]) => <tr key={m}><td>{monthName(m)} {m.slice(0, 4)}</td><td>{n}</td></tr>)}</tbody></table>
          <div className="cols-chart" aria-hidden="true">
            {d.quotes.map(([m, n]) => (
              <div className="col-b" key={m} title={`${monthName(m)} ${m.slice(0, 4)}: ${n} quotation${n === 1 ? '' : 's'} issued`}>
                <span className="cap">{n}</span>
                <span className="bar" style={{ height: n ? `${(n / qMax) * 130}px` : '0px', animationDelay: `${d.quotes.findIndex(([k]) => k === m) * 80 + 350}ms` }} />
              </div>))}
          </div>
          <div className="cols-x" aria-hidden="true">{d.quotes.map(([m]) => <span key={m}>{monthName(m)}</span>)}</div>
          <p className="subtle" style={{ marginTop: 10, fontSize: 14 }}>Bills generated in this period: {billsTotal}. Billing will be switched on once the bill format is agreed.</p>
        </section>

        <section className="section" aria-labelledby="won-h">
          <div className="section-head"><h2 id="won-h">Recently won</h2><span className="sub">This financial year</span></div>
          {d.won.length ? <ul className="list">{d.won.slice(0, 6).map((l) => (
            <li key={l.id}>
              <span><Link to={`/leads/${l.id}`}><b>{l.name}</b></Link><span className="subtle">{l.systemSizeKw ? `, ${l.systemSizeKw} kW` : ''}{l.wonAt ? `, ${fmtDate(l.wonAt, false)}` : ''}</span></span>
              <span className="num" style={{ fontSize: 17, fontWeight: 600 }}>{formatINR0(l.wonValue ?? 0)}</span>
            </li>))}</ul>
            : <Empty icon="trend" title="No wins yet this year" text="When a lead is moved to Won, its value is counted here." />}
        </section>
      </div>
    </>
  );
}
