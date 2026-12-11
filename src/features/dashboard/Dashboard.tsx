import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  collection, count, getAggregateFromServer, getCountFromServer, getDocs, limit, orderBy, query, sum, Timestamp, where,
} from 'firebase/firestore';
import { db } from '../../firebase/init';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../../components/Icon';
import { SunArt } from '../../components/SunArt';
import { Alert, Empty, Loading, usePageTitle } from '../../components/ui';
import { useCountUp } from '../../components/useCountUp';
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

const SHORT: Record<Stage, string> = { new_lead: 'New', contacted: 'Contacted', site_visit: 'Site visit', quotation_sent: 'Quoted', negotiation: 'Talks', won: 'Won', lost: 'Lost' };
const pct = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
function niceMax(v: number) { const steps = [3, 6, 9, 15, 30, 60, 90, 150, 300, 600, 900, 1500]; return steps.find((x) => x >= v) ?? Math.ceil(v / 100) * 100; }

function Chip({ delta, fallback }: { delta: number | null; fallback?: string }) {
  if (delta === null) return fallback ? <span className="chip">{fallback}</span> : null;
  return <span className={`chip${delta < 0 ? ' down' : ''}`}><Icon name="trend" size={13} />{delta >= 0 ? '+' : ''}{delta}%</span>;
}

function Donut({ parts, total }: { parts: { label: string; value: number; color: string }[]; total: number }) {
  const shown = useCountUp(total, 900);
  let cum = 0;
  return (
    <div className="donut-wrap">
      <div className="donut" role="img" aria-label={`${total} leads: ${parts.map((p) => `${p.value} ${p.label}`).join(', ')}`}>
        <svg viewBox="0 0 42 42" aria-hidden="true">
          <circle cx="21" cy="21" r="16" pathLength="100" stroke="#e9eef7" />
          {total > 0 && parts.map((p, i) => {
            const len = Math.max(0, (p.value / total) * 100 - (parts.filter((x) => x.value > 0).length > 1 ? 1.4 : 0));
            const start = cum; cum += (p.value / total) * 100;
            return p.value > 0 ? <circle key={p.label} className="seg" cx="21" cy="21" r="16" pathLength="100" stroke={p.color}
              style={{ ['--len' as string]: len, strokeDasharray: `${len} ${100 - len}`, strokeDashoffset: -start, animationDelay: `${i * 120 + 150}ms` }} /> : null;
          })}
        </svg>
        <div className="center"><b>{Math.round(shown)}</b><span>Total leads</span></div>
      </div>
      <ul className="legend">{parts.map((p) => <li key={p.label}><i style={{ background: p.color }} /><span>{p.label}</span><span>{p.value}</span></li>)}</ul>
    </div>
  );
}

export function Dashboard() {
  const { profile } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [run, setRun] = useState(0); // bumping this reloads the data and replays every animation
  const [hot, setHot] = useState<number | null>(null);
  useEffect(() => {
    (async () => {
      const now = new Date();
      const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const [aggs, quotes, bills, wonSnap, dueSnap, archSnap] = await Promise.all([
        // count + kW per stage: aggregation queries cost ~1 read each (index declared in firestore.indexes.json)
        Promise.all(STAGES.map((s) => getAggregateFromServer(query(collection(db, 'leads'), where('stage', '==', s)), { n: count(), kw: sum('systemSizeKw') }))),
        monthCounts('quotations', 'issuedAt', months),
        monthCounts('bills', 'createdAt', months),
        getDocs(query(collection(db, 'leads'), where('wonAt', '>=', Timestamp.fromDate(fyStart(now))), limit(2000))),
        getDocs(query(collection(db, 'leads'), where('nextFollowUpAt', '<', Timestamp.fromDate(endOfToday)), orderBy('nextFollowUpAt'), limit(40))),
        // archived leads are rare; one small query lets us take them out of the stage totals
        getDocs(query(collection(db, 'leads'), where('archived', '==', true), limit(500))),
      ]);
      const archived = archSnap.docs.map((x) => x.data() as Lead);
      setD({
        stage: Object.fromEntries(STAGES.map((s, i) => [s, {
          n: aggs[i].data().n - archived.filter((l) => l.stage === s).length,
          kw: (aggs[i].data().kw ?? 0) - archived.filter((l) => l.stage === s).reduce((a, l) => a + (l.systemSizeKw ?? 0), 0),
        }])) as Data['stage'],
        quotes, bills,
        won: wonSnap.docs.map((x) => ({ id: x.id, ...x.data() }) as Lead).filter((l) => l.stage === 'won' && l.wonValue != null && !l.archived)
          .sort((a, b) => (b.wonAt?.toMillis() ?? 0) - (a.wonAt?.toMillis() ?? 0)),
        due: dueSnap.docs.map((x) => ({ id: x.id, ...x.data() }) as Lead).filter((l) => l.stage !== 'won' && l.stage !== 'lost' && !l.archived),
      });
    })().catch(() => setErr('The dashboard could not load. Check your connection and refresh the page.'));
  }, [run]);
  usePageTitle('Dashboard');

  const first = profile?.displayName?.split(' ')[0] ?? '';
  const open = d ? STAGES.filter((s) => s !== 'won' && s !== 'lost') : [];
  const openN = d ? open.reduce((a, s) => a + d.stage[s].n, 0) : 0;
  const openKw = d ? open.reduce((a, s) => a + d.stage[s].kw, 0) : 0;
  const totalLeads = d ? STAGES.reduce((a, s) => a + d.stage[s].n, 0) : 0;
  const wonValue = d ? d.won.reduce((a, l) => a + (l.wonValue ?? 0), 0) : 0;
  const wonKw = d ? d.won.reduce((a, l) => a + (l.systemSizeKw ?? 0), 0) : 0;
  const now = new Date();
  const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const pStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const wonIn = (from: number, to: number) => (d ? d.won.filter((l) => { const t = l.wonAt?.toMillis() ?? 0; return t >= from && t < to; }).reduce((a, l) => a + (l.wonValue ?? 0), 0) : 0);
  const wonMonth = wonIn(mStart, Infinity); const wonPrev = wonIn(pStart, mStart);
  const qNow = d ? d.quotes[5][1] : 0; const qPrev = d ? d.quotes[4][1] : 0;
  const billsTotal = d ? d.bills.reduce((a, [, n]) => a + n, 0) : 0;
  // animated figures (hooks run on every render, before any early return)
  const dueN = d ? d.due.length : 0;
  const lateN = d ? d.due.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt.toDate() < new Date(new Date().setHours(0, 0, 0, 0))).length : 0;
  const cOpen = useCountUp(openN); const cQuotes = useCountUp(qNow); const cWon = useCountUp(wonValue / 100, 1100); const cDue = useCountUp(dueN);

  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const header = (
    <section className="hero" aria-label="Today at Niroha">
      <SunArt className="hero-sun" id="hero-sun-fill" />
      <div className="hero-body">
        <h1 className="headline">{greeting}, {first}!</h1>
        {d && <p className="headline-2">{openN === 0 ? 'No open leads in the pipeline yet.' : openKw > 0 ? `${kwFmt(openKw)} is in play across ${openN} open lead${openN === 1 ? '' : 's'}.` : `${openN} open lead${openN === 1 ? ' is' : 's are'} in the pipeline.`}{' '}
          {d.won.length ? `Won since 1 April: ${formatINR0(wonValue)} from ${d.won.length} system${d.won.length === 1 ? '' : 's'}${wonKw ? ` (${kwFmt(wonKw)})` : ''}.` : 'Nothing won yet this financial year.'}</p>}
        <div className="hero-actions">
          <Link className="btn btn-primary" to="/quotations/new"><Icon name="quote" size={16} />New quotation</Link>
          <Link className="btn" to="/leads/new"><Icon name="plus" size={16} />New lead</Link>
          <button className="btn" onClick={() => { setD(null); setHot(null); setRun((n) => n + 1); }} title="Reload the figures and replay the charts" aria-label="Refresh"><Icon name="refresh" size={16} /><span className="btn-label">Refresh</span></button>
        </div>
      </div>
    </section>
  );
  if (err) return <><Alert>{err}</Alert></>;
  if (!d) return <>{header}<Loading /></>;

  const kwMax = niceMax(Math.max(1, ...STAGES.map((s) => d.stage[s].kw)));
  const maxIdx = STAGES.reduce((best, s, i) => (d.stage[s].kw > d.stage[STAGES[best]].kw ? i : best), 0);
  const on = hot ?? maxIdx;
  const qMax = Math.max(1, ...d.quotes.map(([, n]) => n));
  const quotesTotal = d.quotes.reduce((a, [, n]) => a + n, 0);
  const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const g = (...ss: Stage[]) => ss.reduce((a, s) => a + d.stage[s].n, 0);
  const parts = [
    { label: 'Early (new, contacted)', value: g('new_lead', 'contacted'), color: '#4c8df6' },
    { label: 'In progress', value: g('site_visit', 'quotation_sent', 'negotiation'), color: '#ffb020' },
    { label: 'Won', value: g('won'), color: '#12a150' },
    { label: 'Lost', value: g('lost'), color: '#8a97b5' },
  ];
  const ticks = [kwMax, (kwMax * 2) / 3, kwMax / 3, 0];

  return (
    <>
      {header}
      <div className="stat-grid">
        <div className="stat"><div className="stat-top"><span className="stat-ico amber"><Icon name="leads" size={22} /></span><h2>Open leads</h2></div>
          <div className="stat-val"><b>{Math.round(cOpen)}</b>{openKw > 0 && <span className="chip sky">{kwFmt(openKw)}</span>}</div>
          <div className="stat-sub">Leads not yet won or lost</div></div>
        <div className="stat"><div className="stat-top"><span className="stat-ico sky"><Icon name="quote" size={22} /></span><h2>Quotations this month</h2></div>
          <div className="stat-val"><b>{Math.round(cQuotes)}</b><Chip delta={pct(qNow, qPrev)} fallback={qNow > 0 ? 'First this period' : undefined} /></div>
          <div className="stat-sub">Last month total {qPrev}</div></div>
        <div className="stat wide"><div className="stat-top"><span className="stat-ico mint"><Icon name="rupee" size={22} /></span><h2>Revenue won this year</h2></div>
          <div className="stat-val"><b>{formatINR0(Math.round(cWon) * 100)}</b><Chip delta={pct(wonMonth, wonPrev)} fallback={wonMonth > 0 ? 'New this month' : undefined} /></div>
          <div className="stat-sub">This month {formatINR0(wonMonth)}</div></div>
        <div className="stat wide"><div className="stat-top"><span className="stat-ico violet"><Icon name="clock" size={22} /></span><h2>Follow-ups due</h2></div>
          <div className="stat-val"><b>{Math.round(cDue)}</b>{lateN > 0 ? <span className="chip down">{lateN} overdue</span> : dueN > 0 ? <span className="chip warn">Due today</span> : <span className="chip">All clear</span>}</div>
          <div className="stat-sub">Overdue and due today</div></div>
      </div>

      <div className="dash-grid">
        <section className="panel-card" aria-labelledby="pipe-h">
          <header><div><h2 id="pipe-h">Pipeline by stage</h2><p className="sub">System size in kW, one bar per stage</p></div><Link className="see" to="/leads">See all leads</Link></header>
          <div className="colchart" style={{ ['--n' as string]: STAGES.length }} onMouseLeave={() => setHot(null)}>
            <div className="yaxis" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{Number(t.toFixed(0))}</span>)}</div>
            <div className="plot">
              {STAGES.map((s, i) => {
                const h = (d.stage[s].kw / kwMax) * 100;
                return (
                  <button key={s} type="button" className={`col${on === i ? ' hot' : ''}`} onMouseEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => setHot(i)}
                    aria-label={`${STAGE_LABEL[s]}: ${kwFmt(d.stage[s].kw)} across ${d.stage[s].n} lead${d.stage[s].n === 1 ? '' : 's'}`}>
                    {on === i && <span className="tip" style={{ bottom: `calc(${h}% + 34px)` }}><b>{kwFmt(d.stage[s].kw)}</b>{STAGE_LABEL[s]}, {d.stage[s].n} lead{d.stage[s].n === 1 ? '' : 's'}</span>}
                    <span className="num">{Number(d.stage[s].kw.toFixed(1))}</span>
                    <span className="bar" style={{ height: `${h}%`, minHeight: d.stage[s].kw ? 4 : 0, animationDelay: `${i * 70 + 200}ms` }} />
                    <span className="lbl">{SHORT[s]}</span>
                  </button>);
              })}
            </div>
          </div>
          {/* phones: horizontal bars, a column chart is too cramped */}
          <div className="hbars hbars-phone">
            {STAGES.map((s, i) => (
              <Link to="/leads" className="hbar" key={s} title={`${STAGE_LABEL[s]}: ${kwFmt(d.stage[s].kw)} across ${d.stage[s].n} lead${d.stage[s].n === 1 ? '' : 's'}`}>
                <span className="name">{STAGE_LABEL[s]}</span>
                <span className="track"><span className="fill" style={{ width: `${(d.stage[s].kw / kwMax) * 100}%`, display: d.stage[s].kw ? 'block' : 'none', animationDelay: `${i * 70 + 250}ms` }} /></span>
                <span className="val">{kwFmt(d.stage[s].kw)}<small>{d.stage[s].n} lead{d.stage[s].n === 1 ? '' : 's'}</small></span>
              </Link>))}
          </div>
        </section>
        <section className="panel-card" aria-labelledby="mix-h">
          <header><div><h2 id="mix-h">Where leads stand</h2><p className="sub">All leads, grouped</p></div></header>
          <Donut parts={parts} total={totalLeads} />
        </section>
      </div>

      <div className="dash-grid even">
        <section className="panel-card" aria-labelledby="won-h">
          <header><div><h2 id="won-h">Recently won</h2><p className="sub">This financial year</p></div></header>
          {d.won.length ? <ul className="rows">{d.won.slice(0, 5).map((l) => (
            <li key={l.id}>
              <span className="ava" aria-hidden="true">{l.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
              <span className="t"><b><Link to={`/leads/${l.id}`}>{l.name}</Link></b><span>{l.systemSizeKw ? `${l.systemSizeKw} kW, ` : ''}{l.wonAt ? fmtDate(l.wonAt, false) : ''}</span></span>
              <span className="amt">{formatINR0(l.wonValue ?? 0)}</span>
            </li>))}</ul>
            : <Empty icon="trend" title="No wins yet this year" text="When a lead is moved to Won, its value is counted here." />}
        </section>
        <section className="panel-card" aria-labelledby="today-h">
          <header><div><h2 id="today-h">Follow-ups for today</h2><p className="sub">{d.due.length ? `${d.due.length} due` : 'Overdue and due today'}</p></div></header>
          {d.due.length ? <ul className="rows">{d.due.slice(0, 5).map((l) => {
            const at = l.nextFollowUpAt!.toDate(); const late = at < startOfToday;
            return (
              <li key={l.id}>
                <span className="ava" aria-hidden="true">{l.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('')}</span>
                <span className="t"><b>{l.name}</b><span>{l.nextFollowUpNote || STAGE_LABEL[l.stage]}</span></span>
                <span style={{ display: 'grid', justifyItems: 'end', gap: 4 }}>
                  <span className={`amt late`} style={late ? undefined : { color: 'var(--ink-2)' }}>{late ? `Overdue, ${at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
                  <Link className="btn btn-sm" to={`/leads/${l.id}`}>Open lead</Link>
                </span>
              </li>);
          })}</ul>
            : <Empty icon="check" title="Nothing due today" text="Follow-ups you schedule on a lead appear here on the day." />}
        </section>
      </div>

      <section className="panel-card" aria-labelledby="q-h" style={{ marginBottom: 16 }}>
        <header><div><h2 id="q-h">Quotations issued</h2><p className="sub">Last six months. Bills generated in this period: {billsTotal}</p></div><Link className="see" to="/quotations">All quotations</Link></header>
        <table className="sr-only"><caption>Quotations issued per month</caption><thead><tr><th>Month</th><th>Quotations</th></tr></thead>
          <tbody>{d.quotes.map(([m, n]) => <tr key={m}><td>{monthName(m)} {m.slice(0, 4)}</td><td>{n}</td></tr>)}</tbody></table>
        {quotesTotal === 0
          ? <Empty icon="quote" title="No quotations issued yet" text="Once a quotation is issued, the monthly count appears here." />
          : <>
            <div className="mini" aria-hidden="true">
              {d.quotes.map(([m, n], i) => (
                <div className="m" key={m} title={`${monthName(m)} ${m.slice(0, 4)}: ${n} quotation${n === 1 ? '' : 's'} issued`}>
                  <span className="cap">{n}</span>
                  <span className="bar" style={{ height: n ? `${(n / qMax) * 100}px` : '0px', animationDelay: `${i * 80 + 300}ms` }} />
                </div>))}
            </div>
            <div className="mini-x" aria-hidden="true">{d.quotes.map(([m]) => <span key={m}>{monthName(m)}</span>)}</div>
          </>}
      </section>
    </>
  );
}
