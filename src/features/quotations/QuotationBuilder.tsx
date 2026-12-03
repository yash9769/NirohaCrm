import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { formatINR, paiseToRupees, rupeesToPaise } from '../../domain/money';
import type { Component, CustomerSnapshot } from '../../domain/types';
import { price, STANDARD_REF, type LineInput } from '../../engine';
import { fetchComponents } from '../catalog/api';
import { fetchCustomer, fetchCustomers, type CustomerDoc } from '../customers/api';
import { fetchLead } from '../leads/api';
import { useCompany } from '../settings/useCompany';
import { createDraft, fetchQuotation, updateDraft, type DraftPayload } from './api';

interface Row extends LineInput { qtyStr: string; rateStr: string }
const num = (s: string) => { const n = Number(s.replace(/,/g, '')); return Number.isFinite(n) && n >= 0 ? n : 0; };
const paiseOf = (s: string) => { try { return rupeesToPaise(s || '0'); } catch { return 0; } };
const addrOf = (c: { address?: string; city?: string; pincode?: string }) => [c.address, c.city, c.pincode].filter(Boolean).join(', ');

export function QuotationBuilder() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, profile } = useAuth();
  const admin = profile?.role === 'admin';
  const company = useCompany();

  const [catalog, setCatalog] = useState<Component[]>([]);
  const [customers, setCustomers] = useState<CustomerDoc[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [snap, setSnap] = useState<CustomerSnapshot>({ name: '' });
  const [links, setLinks] = useState<{ leadId?: string; customerId?: string }>({ leadId: sp.get('leadId') ?? undefined, customerId: sp.get('customerId') ?? undefined });
  const [discount, setDiscount] = useState('');
  const [mode, setMode] = useState<'intra' | 'inter'>('intra');
  const [kw, setKw] = useState('');
  const [validDays, setValidDays] = useState('15');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [reason, setReason] = useState('');
  const [pick, setPick] = useState('');
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [comps, custs] = await Promise.all([fetchComponents(), fetchCustomers()]);
      setCatalog(comps.filter((c) => c.active)); setCustomers(custs);
      if (id) {
        const q = await fetchQuotation(id);
        if (!q || q.status !== 'draft') { setErr('Only draft quotations can be edited.'); return; }
        setSnap(q.customerSnapshot); setLinks({ leadId: q.leadId, customerId: q.customerId });
        setRows(q.lines.map((l) => ({ ...l, qtyStr: String(l.qty), rateStr: String(paiseToRupees(l.rate)) })));
        setDiscount(q.totals.discount ? String(paiseToRupees(q.totals.discount)) : '');
        setMode(q.gst.mode); setKw(q.variables.systemKw != null ? String(q.variables.systemKw) : '');
        setNotes(q.notes ?? ''); setTerms(q.terms ?? ''); setReason(q.overrideReason ?? '');
        if (q.validUntil) setValidDays(String(Math.max(0, Math.round((q.validUntil.toMillis() - q.createdAt.toMillis()) / 86400000))));
      } else {
        const cid = sp.get('customerId'); const lid = sp.get('leadId');
        let customerId = cid ?? undefined;
        if (lid) {
          const l = await fetchLead(lid);
          if (l) {
            customerId = customerId ?? l.customerId;
            setSnap({ name: l.name, companyName: l.companyName, phone: l.phone, email: l.email, address: addrOf(l) });
            if (l.systemSizeKw) setKw(String(l.systemSizeKw));
            setLinks({ leadId: lid, customerId });
          }
        }
        if (customerId) {
          const c = await fetchCustomer(customerId);
          if (c) { setSnap({ name: c.name, companyName: c.companyName, phone: c.phone, email: c.email, address: addrOf(c), gstin: c.gstin }); setLinks((p) => ({ ...p, customerId })); }
        }
      }
    })().then(() => setReady(true)).catch(() => setErr('Could not load data for the builder.'));
  }, [id, sp]);
  useEffect(() => { if (company && !id) setTerms((t) => t || company.terms); }, [company, id]);

  const gstEnabled = company?.gstEnabled ?? false;
  const result = useMemo(() => rows.length
    ? price(STANDARD_REF.id, {
      lines: rows.map(({ qtyStr, rateStr, ...l }) => ({ ...l, qty: num(qtyStr), rate: paiseOf(rateStr) })),
      discountPaise: paiseOf(discount), gst: { enabled: gstEnabled, mode }, variables: { systemKw: num(kw) } })
    : null, [rows, discount, gstEnabled, mode, kw]);
  const hasOverride = !!result?.lines.some((l) => l.rateSource === 'override');

  function addComponent() {
    const c = catalog.find((x) => x.id === pick);
    if (!c) return;
    setRows((r) => [...r, { componentId: c.id, name: c.name, unit: c.unit, hsn: c.hsn, gstRate: c.gstRate ?? 0, qty: 1,
      catalogRate: c.rate, catalogRev: c.rev, rate: c.rate, qtyStr: '1', rateStr: String(paiseToRupees(c.rate)) }]);
    setPick('');
  }
  function refreshRates() {
    setRows((rs) => rs.map((r) => {
      const c = catalog.find((x) => x.id === r.componentId);
      if (!c || r.rate !== r.catalogRate) return r; // never silently replace an admin override
      return { ...r, catalogRate: c.rate, catalogRev: c.rev, rate: c.rate, rateStr: String(paiseToRupees(c.rate)), gstRate: c.gstRate ?? 0, hsn: c.hsn };
    }));
  }
  const setRow = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));

  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!result) return setErr('Add at least one component.');
    if (hasOverride && !reason.trim()) return setErr('Enter a reason for the rate override.');
    if (result.lines.some((l) => l.qty <= 0)) return setErr('Every quantity must be greater than zero.');
    const payload: DraftPayload = {
      customerSnapshot: { ...snap, name: snap.name.trim() }, formula: STANDARD_REF, variables: kw ? { systemKw: num(kw) } : {},
      lines: result.lines, totals: result.totals, gst: { enabled: gstEnabled, mode }, hasOverride, overrideReason: reason.trim() || undefined,
      validUntil: new Date(Date.now() + num(validDays) * 86400000), notes: notes || undefined, terms: terms || undefined, ...links,
    };
    try {
      const qid = id ? (await updateDraft(id, payload), id) : await createDraft(payload, user!.uid);
      nav(`/quotations/${qid}`);
    } catch { setErr(admin ? 'Could not save. Check the quotation and try again.' : 'Could not save. Staff can only edit their own drafts and cannot change rates; ask an admin.'); }
  }

  if (!ready) return err ? <p className="error">{err}</p> : <p>Loading…</p>;
  return (
    <form onSubmit={save}>
      <h2>{id ? 'Edit draft quotation' : 'New quotation'}</h2>
      {err && <p className="error">{err}</p>}
      <div className="card" style={{ width: 'min(760px,100%)' }}>
        <h3>Customer</h3>
        {!id && !links.leadId && <label>Pick an existing customer
          <select value={links.customerId ?? ''} onChange={(e) => {
            const c = customers.find((x) => x.id === e.target.value);
            if (c) { setSnap({ name: c.name, companyName: c.companyName, phone: c.phone, email: c.email, address: addrOf(c), gstin: c.gstin }); setLinks({ customerId: c.id }); }
          }}><option value="">— or type details below —</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.companyName ? ` (${c.companyName})` : ''}</option>)}</select></label>}
        <div className="grid2">
          <label>Name<input value={snap.name} onChange={(e) => setSnap({ ...snap, name: e.target.value })} required /></label>
          <label>Company<input value={snap.companyName ?? ''} onChange={(e) => setSnap({ ...snap, companyName: e.target.value })} /></label>
          <label>Phone<input value={snap.phone ?? ''} onChange={(e) => setSnap({ ...snap, phone: e.target.value })} /></label>
          <label>GSTIN<input value={snap.gstin ?? ''} onChange={(e) => setSnap({ ...snap, gstin: e.target.value.toUpperCase() })} /></label>
        </div>
        <label>Address<input value={snap.address ?? ''} onChange={(e) => setSnap({ ...snap, address: e.target.value })} /></label>
      </div>
      <h3>Components</h3>
      <div className="row-form" style={{ marginBottom: '.5rem' }}>
        <select value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Add component…</option>
          {catalog.map((c) => <option key={c.id} value={c.id}>{c.name} — {formatINR(c.rate)}/{c.unit}</option>)}</select>
        <button type="button" onClick={addComponent} disabled={!pick}>Add</button>
        <button type="button" className="secondary" onClick={refreshRates} disabled={!rows.length}>Refresh catalog rates</button>
      </div>
      {rows.length > 0 && result && <table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Rate (₹)</th><th>Amount</th><th /></tr></thead><tbody>
        {rows.map((r, i) => (<tr key={i}>
          <td>{r.name}{result.lines[i].rateSource === 'override' && <span className="notice"> (override; catalog {formatINR(r.catalogRate)})</span>}</td>
          <td><input style={{ width: 80 }} inputMode="decimal" value={r.qtyStr} onChange={(e) => setRow(i, { qtyStr: e.target.value })} /></td>
          <td>{r.unit}</td>
          <td><input style={{ width: 110 }} inputMode="decimal" value={r.rateStr} disabled={!admin} title={admin ? '' : 'Only an admin can change a rate'}
            onChange={(e) => setRow(i, { rateStr: e.target.value })} /></td>
          <td>{formatINR(result.lines[i].amount)}</td>
          <td><button type="button" className="secondary" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button></td></tr>))}</tbody></table>}
      {hasOverride && <label>Reason for rate override (required)<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      <div className="card" style={{ width: 'min(760px,100%)', marginTop: '1rem' }}>
        <div className="grid2">
          <label>System size (kW)<input type="number" step="0.01" min="0" value={kw} onChange={(e) => setKw(e.target.value)} /></label>
          <label>Discount (₹)<input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} /></label>
          <label>Valid for (days)<input type="number" min="0" value={validDays} onChange={(e) => setValidDays(e.target.value)} /></label>
          {gstEnabled && <label>GST type<select value={mode} onChange={(e) => setMode(e.target.value as 'intra' | 'inter')}>
            <option value="intra">Same state (CGST + SGST)</option><option value="inter">Other state (IGST)</option></select></label>}
        </div>
        <label>Notes (internal and printed)<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        <label>Terms and conditions<textarea rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} /></label>
        {result && <div><p>Subtotal {formatINR(result.totals.subtotal)} · Discount {formatINR(result.totals.discount)}
          {gstEnabled && <> · CGST {formatINR(result.totals.cgst)} · SGST {formatINR(result.totals.sgst)} · IGST {formatINR(result.totals.igst)}</>}</p>
          <p style={{ fontSize: '1.3rem' }}>Total payable: <b>{formatINR(result.totals.grandTotal)}</b></p></div>}
        <p className="hint">Rates are copied from the catalog into this quotation now. Later catalog changes do not affect it unless you click "Refresh catalog rates".
          Formula: {STANDARD_REF.id} (default).</p>
        <div className="row-form"><button>Save draft</button><button type="button" className="secondary" onClick={() => nav(-1)}>Cancel</button></div>
      </div>
    </form>
  );
}
