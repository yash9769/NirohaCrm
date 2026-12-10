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
import { Icon } from '../../components/Icon';
import { Alert, Card, Empty, Loading, Modal, PageHeader } from '../../components/ui';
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
  const [custom, setCustom] = useState<{ name: string; unit: string; rate: string; gst: string; hsn: string } | null>(null);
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
  /** Admin-only one-off line (e.g. liaison fee) that is not in the catalog. Its rate is entered here, so it is not an override. */
  function addCustom(e: FormEvent) {
    e.preventDefault(); e.stopPropagation(); // React bubbles portal events to the outer quotation form
    if (!custom) return;
    const rate = paiseOf(custom.rate);
    setRows((r) => [...r, { componentId: `custom-${Date.now()}`, name: custom.name.trim(), unit: custom.unit.trim() || 'job', hsn: custom.hsn.trim() || undefined,
      gstRate: num(custom.gst), qty: 1, catalogRate: rate, catalogRev: 0, rate, qtyStr: '1', rateStr: custom.rate }]);
    setCustom(null);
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

  if (!ready) return err ? <Alert>{err}</Alert> : <Loading />;
  return (
    <form onSubmit={save} aria-label="Quotation builder">
      <PageHeader title={id ? 'Edit draft quotation' : 'New quotation'}
        back={id ? { to: `/quotations/${id}`, label: 'Back to quotation' } : { to: '/quotations', label: 'Quotations' }}
        sub="Rates are copied from the catalog when added. Later catalog changes don't affect this quotation." />
      <Alert>{err}</Alert>
      <div className="cols">
        <div className="stack">
          <Card title="Customer" sub={links.leadId ? 'From lead' : links.customerId ? 'From customer record' : 'Pick a customer or type details'}>
            {!id && !links.leadId && <label className="field" style={{ marginBottom: 14 }}>Pick an existing customer
              <select value={links.customerId ?? ''} onChange={(e) => {
                const c = customers.find((x) => x.id === e.target.value);
                if (c) { setSnap({ name: c.name, companyName: c.companyName, phone: c.phone, email: c.email, address: addrOf(c), gstin: c.gstin }); setLinks({ customerId: c.id }); }
              }}><option value="">— or type details below —</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.companyName ? ` (${c.companyName})` : ''}</option>)}</select></label>}
            <div className="form-grid">
              <label className="field">Name<input value={snap.name} onChange={(e) => setSnap({ ...snap, name: e.target.value })} required /></label>
              <label className="field">Company<input value={snap.companyName ?? ''} onChange={(e) => setSnap({ ...snap, companyName: e.target.value })} /></label>
              <label className="field">Phone<input value={snap.phone ?? ''} onChange={(e) => setSnap({ ...snap, phone: e.target.value })} /></label>
              <label className="field">GSTIN<input value={snap.gstin ?? ''} onChange={(e) => setSnap({ ...snap, gstin: e.target.value.toUpperCase() })} /></label>
              <label className="field full">Address<input value={snap.address ?? ''} onChange={(e) => setSnap({ ...snap, address: e.target.value })} /></label>
            </div>
          </Card>
          <section className="card">
            <div className="card-head"><div><h2>Items</h2><div className="sub">{admin ? 'You can change a rate for this quotation only; a reason is required.' : 'Rates come from the catalog. Ask an admin to change a rate.'}</div></div>
              <button type="button" className="btn btn-sm btn-ghost" onClick={refreshRates} disabled={!rows.length}><Icon name="refresh" size={14} />Refresh catalog rates</button></div>
            <div className="card-body">
              <div className="toolbar" style={{ marginBottom: 12 }}>
                <select style={{ flex: '1 1 240px' }} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Component"><option value="">Add component…</option>
                  {catalog.map((c) => <option key={c.id} value={c.id}>{c.name} — {formatINR(c.rate)}/{c.unit}</option>)}</select>
                <button type="button" className="btn" onClick={addComponent} disabled={!pick}><Icon name="plus" size={16} />Add</button>
                {admin && <button type="button" className="btn btn-ghost" onClick={() => setCustom({ name: '', unit: 'job', rate: '', gst: gstEnabled ? '18' : '', hsn: '' })}><Icon name="edit" size={16} />Custom item</button>}
              </div>
              {custom && <Modal title="Add a custom item" onClose={() => setCustom(null)}>
                <form onSubmit={addCustom} aria-label="Custom item">
                  <p className="muted" style={{ marginBottom: 14 }}>For a one-off charge that is not in the catalog, such as a liaison fee or extra structure work. It appears only on this quotation.</p>
                  <div className="form-grid">
                    <label className="field full">Description<input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} required maxLength={200} /></label>
                    <label className="field">Unit<input value={custom.unit} onChange={(e) => setCustom({ ...custom, unit: e.target.value })} placeholder="job, nos, m" /></label>
                    <label className="field">Rate (₹ per unit)<input inputMode="decimal" value={custom.rate} onChange={(e) => setCustom({ ...custom, rate: e.target.value })} required /></label>
                    {gstEnabled && <label className="field">GST %<input type="number" min="0" max="40" step="0.01" value={custom.gst} onChange={(e) => setCustom({ ...custom, gst: e.target.value })} /></label>}
                    {gstEnabled && <label className="field">HSN / SAC<input value={custom.hsn} onChange={(e) => setCustom({ ...custom, hsn: e.target.value })} maxLength={10} /></label>}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                    <button type="button" className="btn" onClick={() => setCustom(null)}>Cancel</button><button className="btn btn-primary">Add item</button></div>
                </form>
              </Modal>}
              {rows.length > 0 && result ? <div className="table-wrap" style={{ margin: '0 -20px' }}><table className="table stack items-edit">
                <thead><tr><th>Item</th><th>Qty</th><th>Rate (₹)</th><th className="r">Amount</th><th /></tr></thead>
                <tbody>{rows.map((r, i) => (<tr key={i}>
                  <td className="cell-main"><div className="primary">{r.name}</div><div className="secondary">{r.componentId.startsWith('custom-') ? 'Custom item, per ' : 'Per '}{r.unit}{gstEnabled && r.hsn ? `, HSN ${r.hsn}` : ''}{gstEnabled ? `, GST ${r.gstRate}%` : ''}</div>
                    {result.lines[i].rateSource === 'override' && <span className="override">Rate changed from catalog {formatINR(r.catalogRate)}</span>}</td>
                  <td className="cell-input" data-label="Quantity"><input className="qty-input" inputMode="decimal" value={r.qtyStr} onChange={(e) => setRow(i, { qtyStr: e.target.value })} aria-label={`Quantity of ${r.name}`} /></td>
                  <td className="cell-input" data-label="Rate (₹)"><input className="rate-input" inputMode="decimal" value={r.rateStr} disabled={!admin} title={admin ? '' : 'Only an admin can change a rate'}
                    onChange={(e) => setRow(i, { rateStr: e.target.value })} aria-label={`Rate of ${r.name}`} /></td>
                  <td className="r" data-label="Amount"><b>{formatINR(result.lines[i].amount)}</b></td>
                  <td className="r cell-actions"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.name}`} title="Remove"><Icon name="trash" size={15} /><span className="phone-only">Remove</span></button></td></tr>))}</tbody></table></div>
                : <Empty icon="box" title="No items yet" text="Add panels, inverter, structure, cabling and labour from the catalog." />}
              {hasOverride && <label className="field" style={{ marginTop: 14 }}>Reason for rate override (required)<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
            </div>
          </section>
          <Card title="Notes and terms">
            <div style={{ display: 'grid', gap: 14 }}>
              <label className="field">Notes (printed)<textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
              <label className="field">Terms and conditions<textarea rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} /></label>
            </div>
          </Card>
        </div>
        <div className="stack sticky">
          <Card title="Summary">
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="form-grid">
                <label className="field">System size (kW)<input type="number" step="0.01" min="0" value={kw} onChange={(e) => setKw(e.target.value)} /></label>
                <label className="field">Valid for (days)<input type="number" min="0" value={validDays} onChange={(e) => setValidDays(e.target.value)} /></label>
              </div>
              <label className="field">Discount (₹)<input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" /></label>
              {gstEnabled && <label className="field">GST type<select value={mode} onChange={(e) => setMode(e.target.value as 'intra' | 'inter')}>
                <option value="intra">Same state (CGST + SGST)</option><option value="inter">Other state (IGST)</option></select></label>}
              <div className="totals-box" style={{ marginTop: 6 }}>
                <div className="line"><span>Subtotal</span><span>{formatINR(result?.totals.subtotal ?? 0)}</span></div>
                {!!result?.totals.discount && <div className="line"><span>Discount</span><span>− {formatINR(result.totals.discount)}</span></div>}
                {gstEnabled && result && <>
                  {mode === 'intra' ? <><div className="line"><span>CGST</span><span>{formatINR(result.totals.cgst)}</span></div>
                    <div className="line"><span>SGST</span><span>{formatINR(result.totals.sgst)}</span></div></>
                    : <div className="line"><span>IGST</span><span>{formatINR(result.totals.igst)}</span></div>}</>}
                {!!result?.totals.roundOff && <div className="line"><span>Round off</span><span>{formatINR(result.totals.roundOff)}</span></div>}
                <div className="grand"><span className="muted">Total payable</span><b>{formatINR(result?.totals.grandTotal ?? 0)}</b></div>
              </div>
              <button className="btn btn-primary btn-block" style={{ height: 42 }}>Save draft</button>
              <button type="button" className="btn btn-block" onClick={() => nav(-1)}>Cancel</button>
              <p className="subtle" style={{ fontSize: 12 }}>Formula: {STANDARD_REF.id} (default, until the client's formula is added).</p>
            </div>
          </Card>
        </div>
      </div>
      {/* phones: the running total and Save stay in reach at the bottom of the screen */}
      <div className="savebar" role="region" aria-label="Quotation total">
        <div><span className="muted">Total payable</span><b className="num">{formatINR(result?.totals.grandTotal ?? 0)}</b></div>
        <button className="btn btn-primary">Save draft</button>
      </div>
    </form>
  );
}
