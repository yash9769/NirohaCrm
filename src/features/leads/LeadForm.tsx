import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { createLead, fetchLead, updateLead, type LeadInput } from './api';

export const SOURCES = ['Walk-in', 'Referral', 'Website', 'Social media', 'Phone enquiry', 'Channel partner', 'Other'];
const empty: LeadInput = { name: '', phone: '', customerType: 'individual', source: 'Walk-in' };

export function LeadForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [f, setF] = useState<LeadInput>(empty);
  const [kw, setKw] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!id) return;
    fetchLead(id).then((l) => { if (l) { setF(l); setKw(l.systemSizeKw?.toString() ?? ''); } });
  }, [id]);
  const set = <K extends keyof LeadInput>(k: K, v: LeadInput[K]) => setF((p) => ({ ...p, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const input: LeadInput = {
      name: f.name.trim(), phone: f.phone.trim(), email: f.email, customerType: f.customerType,
      companyName: f.customerType === 'company' ? f.companyName : undefined, address: f.address, city: f.city,
      source: f.source, notes: f.notes, systemSizeKw: kw ? Number(kw) : undefined,
    };
    try {
      if (id) { await updateLead(id, input); nav(`/leads/${id}`); }
      else nav(`/leads/${await createLead(input, user!.uid)}`);
    } catch { setErr('Could not save. Check required fields and your permissions.'); }
  }
  return (
    <form onSubmit={submit} className="card" style={{ width: 'min(720px,100%)' }}>
      <h2>{id ? 'Edit lead' : 'New lead'}</h2>
      <div className="grid2">
        <label>Type<select value={f.customerType} onChange={(e) => set('customerType', e.target.value as LeadInput['customerType'])}>
          <option value="individual">Individual (B2C)</option><option value="company">Company (B2B)</option></select></label>
        {f.customerType === 'company' && <label>Company name<input value={f.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} required /></label>}
        <label>Contact name<input value={f.name} onChange={(e) => set('name', e.target.value)} required maxLength={120} /></label>
        <label>Phone<input value={f.phone} onChange={(e) => set('phone', e.target.value)} required maxLength={20} inputMode="tel" /></label>
        <label>Email<input type="email" value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></label>
        <label>Source<select value={f.source ?? ''} onChange={(e) => set('source', e.target.value)}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Expected system size (kW)<input type="number" step="0.1" min="0" value={kw} onChange={(e) => setKw(e.target.value)} /></label>
        <label>City<input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></label>
      </div>
      <label>Address<textarea rows={2} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></label>
      <label>Notes<textarea rows={3} value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} maxLength={5000} /></label>
      {err && <p className="error">{err}</p>}
      <div className="row-form"><button>Save</button><button type="button" className="secondary" onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}
