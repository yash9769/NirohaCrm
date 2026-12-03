import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getCountFromServer, getDocs, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../../firebase/init';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../../components/Icon';
import { Alert, Card, DueChip, Empty, Loading, PageHeader, StageBadge } from '../../components/ui';
import { formatINR0 } from '../../domain/money';
import { STAGES, STAGE_LABEL, type Lead, type Stage } from '../../domain/types';

/** Indian financial year start (1 April) for a date. */
export function fyStart(d: Date): Date { return new Date(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1, 3, 1); }
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

interface Data {
  byStage: Record<Stage, number>;
  quotes: [string, number][]; bills: [string, number][];
  revenueFY: number; revenueMonth: number; wonCountFY: number; due: Lead[];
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
  useEffect(() => {
    (async () => {
      const now = new Date();
      const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
      const fy = fyStart(now);
      const [counts, quotes, bills, wonSnap, dueSnap] = await Promise.all([
        Promise.all(STAGES.map((s) => getCountFromServer(query(collection(db, 'leads'), where('stage', '==', s))))),
        monthCounts('quotations', 'issuedAt', months),
        monthCounts('bills', 'createdAt', months),
        // single-field range => no composite index needed; stage re-checked client-side
        getDocs(query(collection(db, 'leads'), where('wonAt', '>=', Timestamp.fromDate(fy)), limit(2000))),
        getDocs(query(collection(db, 'leads'), where('nextFollowUpAt', '<=', Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))), orderBy('nextFollowUpAt'), limit(40))),
      ]);
      const byStage = Object.fromEntries(STAGES.map((s, i) => [s, counts[i].data().count])) as Record<Stage, number>;
      const won = wonSnap.docs.map((x) => x.data() as Lead).filter((l) => l.stage === 'won' && l.wonValue != null);
      const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      setD({
        byStage, quotes, bills, wonCountFY: won.length,
        revenueFY: won.reduce((a, l) => a + (l.wonValue ?? 0), 0),
        revenueMonth: won.filter((l) => l.wonAt && l.wonAt.toMillis() >= mStart).reduce((a, l) => a + (l.wonValue ?? 0), 0),
        due: dueSnap.docs.map((x) => ({ id: x.id, ...x.data() }) as Lead).filter((l) => l.stage !== 'won' && l.stage !== 'lost'),
      });
    })().catch(() => setErr('Could not load the dashboard.'));
  }, []);

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const header = (
    <PageHeader title="Dashboard"
      sub={`${greet}, ${profile?.displayName?.split(' ')[0] ?? ''} · ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`}
      actions={<><Link className="btn" to="/quotations/new"><Icon name="quote" size={16} />New quotation</Link>
        <Link className="btn btn-primary" to="/leads/new"><Icon name="plus" size={16} />New lead</Link></>} />
  );
  if (err) return <>{header}<Alert>{err}</Alert></>;
  if (!d) return <>{header}<Loading /></>;

  const open = STAGES.filter((s) => s !== 'won' && s !== 'lost').reduce((a, s) => a + d.byStage[s], 0);
  const stageMax = Math.max(1, ...STAGES.map((s) => d.byStage[s]));
  const qMax = Math.max(1, ...d.quotes.map(([, n]) => n));
  const qTotal = d.quotes.reduce((a, [, n]) => a + n, 0);
  const billsTotal = d.bills.reduce((a, [, n]) => a + n, 0);
  const overdue = d.due.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt.toDate().toDateString() !== new Date().toDateString()).length;
  const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

  return (
    <>
      {header}
      <div className="kpis">
        <div className="card kpi"><div className="label"><span className="ico"><Icon name="rupee" size={16} /></span>Revenue won this FY</div>
          <div className="value">{formatINR0(d.revenueFY)}</div><div className="foot">{d.wonCountFY} deal{d.wonCountFY === 1 ? '' : 's'} since 1 April</div></div>
        <div className="card kpi"><div className="label"><span className="ico sun"><Icon name="trend" size={16} /></span>Won this month</div>
          <div className="value">{formatINR0(d.revenueMonth)}</div><div className="foot">{new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</div></div>
        <div className="card kpi"><div className="label"><span className="ico"><Icon name="leads" size={16} /></span>Open pipeline</div>
          <div className="value">{open}</div><div className="foot">leads not yet won or lost</div></div>
        <div className="card kpi"><div className="label"><span className={`ico ${d.due.length ? 'warn' : ''}`}><Icon name={d.due.length ? 'alert' : 'check'} size={16} /></span>Follow-ups due</div>
          <div className="value">{d.due.length}</div><div className="foot">{d.due.length ? `${overdue} overdue · ${d.due.length - overdue} today` : 'All caught up'}</div></div>
      </div>

      <div className="cols-2" style={{ marginBottom: 18 }}>
        <Card title="Pipeline by stage" sub="Number of leads in each stage">
          <div className="hbars" role="table" aria-label="Leads by stage">
            {STAGES.map((s) => (
              <Link to="/leads" className="hbar" key={s} role="row" title={`${STAGE_LABEL[s]}: ${d.byStage[s]} lead${d.byStage[s] === 1 ? '' : 's'}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                <span className="name" role="cell">{STAGE_LABEL[s]}</span>
                <span className="track"><span className="fill" style={{ width: `${(d.byStage[s] / stageMax) * 100}%`, display: d.byStage[s] ? 'block' : 'none' }} /></span>
                <span className="val" role="cell">{d.byStage[s]}</span>
              </Link>))}
          </div>
        </Card>
        <Card title="Quotations issued" sub={`${qTotal} in the last 6 months · bills generated: ${billsTotal}${billsTotal ? '' : ' (billing not set up yet)'}`}>
          <div className="cols-chart" role="table" aria-label="Quotations issued per month">
            {d.quotes.map(([m, n]) => (
              <div className="col-b" key={m} role="row" title={`${monthName(m)} ${m.slice(0, 4)}: ${n} quotation${n === 1 ? '' : 's'} issued`}>
                <span className="cap" role="cell">{n}</span>
                <span className="bar" style={{ height: n ? `${(n / qMax) * 150}px` : '0px' }} />
              </div>))}
          </div>
          <div className="cols-x">{d.quotes.map(([m]) => <span key={m}>{monthName(m)}</span>)}</div>
        </Card>
      </div>

      <Card title="Follow-ups due" sub="Overdue and today, open leads only" bodyClass="flush">
        {d.due.length ? (
          <div className="table-wrap"><table className="table"><thead><tr><th>Lead</th><th>Stage</th><th>Due</th><th>What to do</th><th /></tr></thead>
            <tbody>{d.due.map((l) => (<tr key={l.id}>
              <td><div className="primary">{l.name}</div><div className="secondary">{l.companyName ?? l.phone}</div></td>
              <td><StageBadge stage={l.stage} /></td><td><DueChip at={l.nextFollowUpAt} /></td>
              <td className="muted">{l.nextFollowUpNote}</td>
              <td className="r"><Link className="btn btn-sm" to={`/leads/${l.id}`}>Open<Icon name="arrow" size={14} /></Link></td></tr>))}</tbody></table></div>
        ) : <Empty icon="check" title="Nothing due" text="No follow-ups are overdue or due today." />}
      </Card>
    </>
  );
}
