import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getCountFromServer, getDocs, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../../firebase/init';
import { formatINR } from '../../domain/money';
import { fmtDate } from '../../firebase/data';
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
        getDocs(query(collection(db, 'leads'), where('nextFollowUpAt', '<=', Timestamp.now()), orderBy('nextFollowUpAt'), limit(40))),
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
  if (err) return <p className="error">{err}</p>;
  if (!d) return <p>Loading…</p>;
  const max = Math.max(1, ...d.quotes.map(([, n]) => n), ...d.bills.map(([, n]) => n));
  return (
    <section>
      <h2>Dashboard</h2>
      <div className="stats">
        <div className="stat"><b>{formatINR(d.revenueFY)}</b>Revenue won this FY ({d.wonCountFY} deals)</div>
        <div className="stat"><b>{formatINR(d.revenueMonth)}</b>Revenue won this month</div>
        <div className="stat"><b>{d.due.length}</b>Follow-ups due</div>
      </div>
      <h3>Leads by stage</h3>
      <div className="stats">{STAGES.map((s) => <div className="stat" key={s}><b>{d.byStage[s]}</b>{STAGE_LABEL[s]}</div>)}</div>
      <h3>Quotations issued and bills generated (last 6 months)</h3>
      <table><thead><tr><th>Month</th><th>Quotations</th><th>Bills</th></tr></thead><tbody>
        {d.quotes.map(([m, n], i) => (<tr key={m}><td>{m}</td>
          <td><span style={{ display: 'inline-block', height: 10, width: `${(n / max) * 160}px`, background: '#0b6e4f', marginRight: 6 }} />{n}</td>
          <td><span style={{ display: 'inline-block', height: 10, width: `${(d.bills[i][1] / max) * 160}px`, background: '#c58b00', marginRight: 6 }} />{d.bills[i][1]}</td></tr>))}
      </tbody></table>
      <h3>Follow-ups due</h3>
      {d.due.length ? <table><thead><tr><th>Lead</th><th>Due</th><th>Note</th></tr></thead><tbody>
        {d.due.map((l) => <tr key={l.id}><td><Link to={`/leads/${l.id}`}>{l.name}</Link></td><td>{fmtDate(l.nextFollowUpAt)}</td><td>{l.nextFollowUpNote}</td></tr>)}</tbody></table>
        : <p className="hint">Nothing due. </p>}
    </section>
  );
}
