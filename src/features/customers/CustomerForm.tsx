import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { createCustomer, fetchCustomer, updateCustomer, type Contact, type CustomerInput } from './api';

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export function CustomerForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [f, setF] = useState<CustomerInput>({ type: 'individual', name: '', phone: '', contacts: [] });
  const [err, setErr] = useState('');
  useEffect(() => { if (id) fetchCustomer(id).then((c) => c && setF(c)); }, [id]);
  const set = <K extends keyof CustomerInput>(k: K, v: CustomerInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const contacts = f.contacts ?? [];
  const setContact = (i: number, patch: Partial<Contact>) =>
    set('contacts', contacts.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const gstin = f.gstin?.trim().toUpperCase(); const pan = f.pan?.trim().toUpperCase();
    if (gstin && !GSTIN_RE.test(gstin)) return setErr('GSTIN format is invalid (15 characters, e.g. 27ABCDE1234F1Z5).');
    if (pan && !PAN_RE.test(pan)) return setErr('PAN format is invalid (e.g. ABCDE1234F).');
    try {
      if (id) { await updateCustomer(id, f); nav(`/customers/${id}`); }
      else nav(`/customers/${await createCustomer(f, user!.uid)}`);
    } catch { setErr('Could not save. Check required fields.'); }
  }
  return (
    <form onSubmit={submit} className="card" style={{ width: 'min(760px,100%)' }}>
      <h2>{id ? 'Edit customer' : 'New customer'}</h2>
      <div className="grid2">
        <label>Type<select value={f.type} onChange={(e) => set('type', e.target.value as CustomerInput['type'])}>
          <option value="individual">Individual (B2C)</option><option value="company">Company (B2B)</option></select></label>
        {f.type === 'company' && <label>Company name<input value={f.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} required /></label>}
        <label>{f.type === 'company' ? 'Primary contact' : 'Name'}<input value={f.name} onChange={(e) => set('name', e.target.value)} required /></label>
        <label>Phone<input value={f.phone} onChange={(e) => set('phone', e.target.value)} required inputMode="tel" /></label>
        <label>Email<input type="email" value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></label>
        <label>City<input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></label>
        <label>Pincode<input value={f.pincode ?? ''} onChange={(e) => set('pincode', e.target.value)} /></label>
        <label>GSTIN (optional)<input value={f.gstin ?? ''} onChange={(e) => set('gstin', e.target.value)} maxLength={15} /></label>
        <label>PAN (optional)<input value={f.pan ?? ''} onChange={(e) => set('pan', e.target.value)} maxLength={10} /></label>
      </div>
      <label>Address<textarea rows={2} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></label>
      {f.type === 'company' && <>
        <h3>Other contact persons</h3>
        {contacts.map((c, i) => (<div className="row-form" key={i}>
          <input placeholder="Name" value={c.name} onChange={(e) => setContact(i, { name: e.target.value })} />
          <input placeholder="Designation" value={c.designation ?? ''} onChange={(e) => setContact(i, { designation: e.target.value })} />
          <input placeholder="Phone" value={c.phone ?? ''} onChange={(e) => setContact(i, { phone: e.target.value })} />
          <input placeholder="Email" value={c.email ?? ''} onChange={(e) => setContact(i, { email: e.target.value })} />
          <button type="button" className="secondary" onClick={() => set('contacts', contacts.filter((_, j) => j !== i))}>Remove</button></div>))}
        <button type="button" className="secondary" onClick={() => set('contacts', [...contacts, { name: '' }])}>+ Add contact person</button></>}
      <label>Notes<textarea rows={2} value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></label>
      {err && <p className="error">{err}</p>}
      <div className="row-form"><button>Save</button><button type="button" className="secondary" onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}
