import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Icon } from '../../components/Icon';
import { Alert, PageHeader } from '../../components/ui';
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
    <>
      <PageHeader title={id ? 'Edit customer' : 'New customer'} back={id ? { to: `/customers/${id}`, label: 'Back to customer' } : { to: '/customers', label: 'Customers' }} />
      <form onSubmit={submit} className="card" style={{ maxWidth: 860 }}>
        <div className="card-body">
          <Alert>{err}</Alert>
          <div className="form-section">
            <h3>Customer</h3>
            <div className="form-grid">
              <label className="field">Type<select value={f.type} onChange={(e) => set('type', e.target.value as CustomerInput['type'])}>
                <option value="individual">Individual (B2C)</option><option value="company">Company / society (B2B)</option></select></label>
              {f.type === 'company' ? <label className="field">Company name<input value={f.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} required /></label> : <span />}
              <label className="field">{f.type === 'company' ? 'Primary contact' : 'Name'}<input value={f.name} onChange={(e) => set('name', e.target.value)} required /></label>
              <label className="field">Phone<input value={f.phone} onChange={(e) => set('phone', e.target.value)} required inputMode="tel" /></label>
              <label className="field">Email<input type="email" value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} /></label>
              <label className="field">City / area<input value={f.city ?? ''} onChange={(e) => set('city', e.target.value)} /></label>
              <label className="field full">Address<textarea rows={2} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} /></label>
              <label className="field">Pincode<input value={f.pincode ?? ''} onChange={(e) => set('pincode', e.target.value)} inputMode="numeric" /></label>
            </div>
          </div>
          <div className="form-section">
            <h3>Tax details <span className="subtle" style={{ fontWeight: 400 }}>(optional)</span></h3>
            <div className="form-grid">
              <label className="field">GSTIN<input value={f.gstin ?? ''} onChange={(e) => set('gstin', e.target.value.toUpperCase())} maxLength={15} placeholder="27ABCDE1234F1Z5" /></label>
              <label className="field">PAN<input value={f.pan ?? ''} onChange={(e) => set('pan', e.target.value.toUpperCase())} maxLength={10} placeholder="ABCDE1234F" /></label>
            </div>
          </div>
          {f.type === 'company' && <div className="form-section">
            <h3>Other contact persons</h3>
            <div style={{ display: 'grid', gap: 10 }}>
              {contacts.map((c, i) => (<div className="form-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr)) auto', alignItems: 'end' }} key={i}>
                <label className="field">Name<input value={c.name} onChange={(e) => setContact(i, { name: e.target.value })} /></label>
                <label className="field">Designation<input value={c.designation ?? ''} onChange={(e) => setContact(i, { designation: e.target.value })} /></label>
                <label className="field">Phone<input value={c.phone ?? ''} onChange={(e) => setContact(i, { phone: e.target.value })} /></label>
                <label className="field">Email<input value={c.email ?? ''} onChange={(e) => setContact(i, { email: e.target.value })} /></label>
                <button type="button" className="btn btn-ghost" onClick={() => set('contacts', contacts.filter((_, j) => j !== i))} aria-label="Remove contact"><Icon name="trash" size={16} /></button></div>))}
              <div><button type="button" className="btn btn-sm" onClick={() => set('contacts', [...contacts, { name: '' }])}><Icon name="plus" size={14} />Add contact person</button></div>
            </div>
          </div>}
          <div className="form-section">
            <label className="field">Notes<textarea rows={2} value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} /></label>
          </div>
        </div>
        <div className="form-foot"><button type="button" className="btn" onClick={() => nav(-1)}>Cancel</button><button className="btn btn-primary">Save customer</button></div>
      </form>
    </>
  );
}
