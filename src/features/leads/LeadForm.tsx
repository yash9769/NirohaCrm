import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Alert, Loading, PageHeader } from '../../components/ui';
import { createLead, fetchLead, findByPhone, updateLead, type LeadInput } from './api';
import { STAGE_LABEL, type Stage } from '../../domain/types';

export const SOURCES = ['Walk-in', 'Referral', 'Website', 'Social media', 'Phone enquiry', 'Channel partner', 'Other'];
const empty: LeadInput = { name: '', phone: '', customerType: 'individual', source: 'Walk-in' };

export function LeadForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [f, setF] = useState<LeadInput>(empty);
  const [kw, setKw] = useState('');
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(!id);
  const [busy, setBusy] = useState(false);
  const [dupes, setDupes] = useState<Awaited<ReturnType<typeof findByPhone>>>([]);
  useEffect(() => { // new leads only: warn when the phone number is already in the CRM
    if (id) return;
    const t = setTimeout(() => { findByPhone(f.phone).then(setDupes).catch(() => setDupes([])); }, 500);
    return () => clearTimeout(t);
  }, [f.phone, id]);
  useEffect(() => {
    if (!id) return;
    fetchLead(id).then((l) => { if (l) { setF(l); setKw(l.systemSizeKw?.toString() ?? ''); } setReady(true); });
  }, [id]);
  const set = <K extends keyof LeadInput>(k: K, v: LeadInput[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    const input: LeadInput = {
      name: f.name.trim(), phone: f.phone.trim(), email: f.email, customerType: f.customerType,
      companyName: f.customerType === 'company' ? f.companyName : undefined, address: f.address, city: f.city,
      source: f.source, notes: f.notes, systemSizeKw: kw ? Number(kw) : undefined,
    };
    try {
      if (id) { await updateLead(id, input); nav(`/leads/${id}`); }
      else nav(`/leads/${await createLead(input, user!.uid)}`);
    } catch { setErr('Could not save. Check required fields and your permissions.'); setBusy(false); }
  }
  if (!ready) return <Loading />;
  return (
    <>
      <PageHeader title={id ? 'Edit lead' : 'New lead'} back={id ? { to: `/leads/${id}`, label: 'Back to lead' } : { to: '/leads', label: 'Leads' }}
        sub={id ? undefined : 'Capture an enquiry. You can add details later.'} />
      <form onSubmit={submit} className="card" style={{ maxWidth: 820 }}>
        <div className="card-body">
          <Alert>{err}</Alert>
          <div className="form-section">
            <h3>Contact</h3>
            <div className="form-grid">
              <label className="field">Type<select value={f.customerType} onChange={(e) => set('customerType', e.target.value as LeadInput['customerType'])}>
                <option value="individual">Individual (home owner)</option><option value="company">Company / society (B2B)</option></select></label>
              {f.customerType === 'company' ? <label className="field">Company name<input value={f.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} required /></label> : <span />}
              <label className="field">Contact name<input value={f.name} onChange={(e) => set('name', e.target.value)} required maxLength={120} /></label>
              <label className="field">Phone<input value={f.phone} onChange={(e) => set('phone', e.target.value)} required maxLength={20} inputMode="tel" aria-describedby={dupes.length ? 'dupe-note' : undefined} /></label>
              {dupes.length > 0 && <div className="alert warn full" id="dupe-note" style={{ marginBottom: 0 }}>
                <div>This phone number is already in the CRM:{' '}
                  {dupes.map((x, i) => <span key={x.id}>{i > 0 && ', '}<Link to={x.kind === 'lead' ? `/leads/${x.id}` : `/customers/${x.id}`}>{x.name}</Link> ({x.kind === 'lead' ? `lead, ${STAGE_LABEL[x.detail as Stage] ?? x.detail}` : 'customer'})</span>)}.
                  {' '}You can still save a new lead.</div></div>}
              <label className="field">Email<input type="email" value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></label>
              <label className="field">Source<select value={f.source ?? ''} onChange={(e) => set('source', e.target.value)}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></label>
            </div>
          </div>
          <div className="form-section">
            <h3>Site</h3>
            <div className="form-grid">
              <label className="field">Expected system size (kW)<input type="number" step="0.1" min="0" value={kw} onChange={(e) => setKw(e.target.value)} /></label>
              <label className="field">City / area<input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></label>
              <label className="field full">Address<textarea rows={2} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></label>
              <label className="field full">Notes<textarea rows={3} value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} maxLength={5000} placeholder="Roof type, monthly bill, decision maker…" /></label>
            </div>
          </div>
        </div>
        <div className="form-foot"><button type="button" className="btn" onClick={() => nav(-1)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save lead'}</button></div>
      </form>
    </>
  );
}
