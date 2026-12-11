import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../firebase/init';
import { resetCompanyCache } from './useCompany';
import { Icon } from '../../components/Icon';
import { Alert, Card, PageHeader } from '../../components/ui';

interface Company {
  name: string; address: string; phone: string; email: string; gstin: string; pan: string;
  bankName: string; bankAccount: string; bankIfsc: string; terms: string; gstEnabled: boolean;
}
const blank: Company = { name: 'Niroha Solar Solutions', address: '', phone: '', email: '', gstin: '', pan: '',
  bankName: '', bankAccount: '', bankIfsc: '', terms: '', gstEnabled: false };

const TOP = ['users', 'leads', 'interactions', 'customers', 'components', 'formulas', 'quotations', 'bills', 'counters', 'settings'];

/** JSON-safe copy: Firestore Timestamps become { "$ts": ISO-8601 }. */
function plain(v: unknown): unknown {
  if (v instanceof Timestamp) return { $ts: v.toDate().toISOString() };
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}

export function Settings() {
  const [c, setC] = useState<Company>(blank);
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { getDoc(doc(db, 'settings', 'company')).then((s) => s.exists() && setC({ ...blank, ...(s.data() as Partial<Company>) })); }, []);
  const set = <K extends keyof Company>(k: K, v: Company[K]) => setC((p) => ({ ...p, [k]: v }));

  async function save(e: FormEvent) {
    e.preventDefault();
    try { await setDoc(doc(db, 'settings', 'company'), { ...c, updatedAt: serverTimestamp() }); resetCompanyCache(); setMsg('Saved.'); }
    catch { setMsg('Could not save.'); }
  }
  async function backup() {
    setBusy(true); setMsg('Reading all data…');
    try {
      const out: Record<string, unknown[]> = {};
      let n = 0;
      for (const name of TOP) {
        const s = await getDocs(collection(db, name));
        out[name] = s.docs.map((d) => ({ _id: d.id, ...(plain(d.data()) as object) }));
        n += s.size;
        if (name === 'components') {
          out.rateHistory = [];
          for (const d of s.docs) {
            const h = await getDocs(collection(db, 'components', d.id, 'rateHistory'));
            h.forEach((x) => out.rateHistory.push({ _id: `${d.id}/${x.id}`, ...(plain(x.data()) as object) }));
            n += h.size;
          }
        }
      }
      const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data: out }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `niroha-crm-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); URL.revokeObjectURL(a.href);
      localStorage.setItem('lastBackup', new Date().toISOString());
      setMsg(`Backup downloaded (${n} records). Store it somewhere safe, e.g. the company Google Drive.`);
    } catch { setMsg('Backup failed.'); }
    setBusy(false);
  }
  const last = localStorage.getItem('lastBackup');
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
  return (
    <>
      <PageHeader title="Settings" sub="Company details printed on quotations and bills, and data backup." />
      {msg && <Alert kind={msg.startsWith('Could not') || msg.startsWith('Backup failed') ? 'error' : 'ok'}>{msg}</Alert>}
      <div className="cols">
        <form onSubmit={save} className="card" aria-label="Company profile">
          <div className="card-head"><div><h2>Company profile</h2><div className="sub">Printed on quotations and bills</div></div></div>
          <div className="card-body">
            <div className="form-section"><div className="form-grid">
              <label className="field full">Company name<input value={c.name} onChange={(e) => set('name', e.target.value)} required /></label>
              <label className="field full">Address<textarea rows={2} value={c.address} onChange={(e) => set('address', e.target.value)} /></label>
              <label className="field">Phone<input value={c.phone} onChange={(e) => set('phone', e.target.value)} /></label>
              <label className="field">Email<input value={c.email} onChange={(e) => set('email', e.target.value)} /></label>
              <label className="field">GSTIN<input value={c.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} maxLength={15} /></label>
              <label className="field">PAN<input value={c.pan} onChange={(e) => set('pan', e.target.value.toUpperCase())} maxLength={10} /></label>
            </div></div>
            <div className="form-section"><h3>Bank details</h3><div className="form-grid three">
              <label className="field">Bank name<input value={c.bankName} onChange={(e) => set('bankName', e.target.value)} /></label>
              <label className="field">Account number<input value={c.bankAccount} onChange={(e) => set('bankAccount', e.target.value)} /></label>
              <label className="field">IFSC<input value={c.bankIfsc} onChange={(e) => set('bankIfsc', e.target.value.toUpperCase())} /></label>
            </div></div>
            <div className="form-section"><h3>Quotations</h3>
              <label className="check" style={{ marginBottom: 14 }}><input type="checkbox" checked={c.gstEnabled} onChange={(e) => set('gstEnabled', e.target.checked)} />
                Show GST fields (CGST / SGST / IGST breakup and HSN codes)</label>
              <label className="field">Default terms and conditions<textarea rows={5} value={c.terms} onChange={(e) => set('terms', e.target.value)} /></label>
            </div>
          </div>
          <div className="form-foot"><button className="btn btn-primary">Save settings</button></div>
        </form>
        <div className="stack sticky">
          <Card title="Backup" sub="The free plan has no automatic backups">
            <p style={{ marginBottom: 12 }}>Download a full backup <b>at least once a month</b> and keep it somewhere safe, such as the company Google Drive.</p>
            <div className={`alert ${days == null || days > 31 ? 'warn' : 'ok'}`} style={{ marginBottom: 14 }}>
              <Icon name={days == null || days > 31 ? 'alert' : 'check'} size={17} />
              <div>{days == null ? 'No backup taken from this browser yet.' : `Last backup from this browser: ${new Date(last!).toLocaleDateString('en-IN')} (${days} day${days === 1 ? '' : 's'} ago).`}</div></div>
            <button className="btn btn-primary btn-block" onClick={backup} disabled={busy}><Icon name="download" size={16} />{busy ? 'Preparing…' : 'Download full backup (JSON)'}</button>
          </Card>
        </div>
      </div>
    </>
  );
}
