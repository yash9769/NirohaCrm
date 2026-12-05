import { amountInWords, formatINR } from '../../domain/money';
import type { Quotation } from '../../domain/types';
import { fmtDate } from '../../firebase/data';
import { SunMark } from '../../components/Icon';
import type { CompanyProfile } from '../settings/useCompany';

export type PrintMode = 'detailed' | 'summary';

/** Printed from the stored (frozen) document only: detailed and summary are two views of one snapshot. */
export function PrintSheet({ q, company, mode }: { q: Quotation; company: CompanyProfile; mode: PrintMode }) {
  const gst = q.gst.enabled;
  const t = q.totals;
  const kw = q.variables.systemKw;
  const c = q.customerSnapshot;
  return (
    <article className="sheet">
      {q.status === 'draft' && <div className="watermark">DRAFT</div>}
      <header className="sheet-head">
        <div className="co">
          <span className="brand-mark"><SunMark size={26} /></span>
          <div><h1>{company.name}</h1>
            {company.address && <div>{company.address}</div>}
            <div>{[company.phone, company.email].filter(Boolean).join(', ')}</div>
            {gst && company.gstin && <div>GSTIN: {company.gstin}</div>}</div>
        </div>
        <div className="right"><div className="doc-title">QUOTATION</div>
          <div style={{ marginTop: 6 }}><b>{q.number ?? 'Draft'}</b></div>
          <div>Date: {fmtDate(q.issuedAt ?? q.createdAt, false)}</div>
          {q.validUntil && <div>Valid until: {fmtDate(q.validUntil, false)}</div>}</div>
      </header>
      <div className="meta-grid">
        <div className="box"><h4>Quotation for</h4>
          <b>{c.companyName ?? c.name}</b>{c.companyName && <div>Attn: {c.name}</div>}
          {c.address && <div>{c.address}</div>}
          <div>{[c.phone, c.email].filter(Boolean).join(', ')}</div>
          {gst && c.gstin && <div>GSTIN: {c.gstin}</div>}</div>
        <div className="box"><h4>System</h4>
          <b>{kw ? `${kw} kW ` : ''}Rooftop solar power system</b>
          <div>Supply, installation and commissioning</div>
          {q.revision > 1 && <div>Revision {q.revision}</div>}</div>
      </div>

      {mode === 'detailed' ? (<>
        <table className="items"><thead><tr><th>#</th><th>Description</th>{gst && <th>HSN/SAC</th>}<th className="r">Qty</th><th>Unit</th>
          <th className="r">Rate</th>{gst && <th className="r">GST %</th>}<th className="r">Amount</th></tr></thead>
          <tbody>{q.lines.map((l, i) => (<tr key={i}><td>{i + 1}</td><td>{l.name}</td>{gst && <td>{l.hsn}</td>}
            <td className="r">{l.qty}</td><td>{l.unit}</td><td className="r">{formatINR(l.rate)}</td>
            {gst && <td className="r">{l.gstRate}</td>}<td className="r">{formatINR(l.amount)}</td></tr>))}</tbody></table>
        <table className="totals"><tbody>
          <tr><td>Subtotal</td><td className="r">{formatINR(t.subtotal)}</td></tr>
          {t.discount > 0 && <tr><td>Discount</td><td className="r">− {formatINR(t.discount)}</td></tr>}
          {gst && <><tr><td>Taxable value</td><td className="r">{formatINR(t.taxable)}</td></tr>
            {t.cgst > 0 && <tr><td>CGST</td><td className="r">{formatINR(t.cgst)}</td></tr>}
            {t.sgst > 0 && <tr><td>SGST</td><td className="r">{formatINR(t.sgst)}</td></tr>}
            {t.igst > 0 && <tr><td>IGST</td><td className="r">{formatINR(t.igst)}</td></tr>}</>}
          {t.roundOff !== 0 && <tr><td>Round off</td><td className="r">{formatINR(t.roundOff)}</td></tr>}
          <tr className="grand"><td>Total payable</td><td className="r">{formatINR(t.grandTotal)}</td></tr></tbody></table>
      </>) : (
        <section className="summary">
          <div>Supply, installation and commissioning of {kw ? <b>{kw} kW </b> : ''}rooftop solar power system as per the scope discussed.</div>
          <p className="big">Total payable: <b>{formatINR(t.grandTotal)}</b>{gst ? ' (inclusive of GST)' : ''}</p>
        </section>)}
      <p className="words">{amountInWords(t.grandTotal)}</p>
      {q.notes && <section className="blk"><b>Notes</b><div className="pre">{q.notes}</div></section>}
      {q.terms && <section className="blk"><b>Terms and conditions</b><div className="pre">{q.terms}</div></section>}
      {(company.bankName || company.bankAccount) && <section className="blk"><b>Bank details</b>{company.bankName}, account {company.bankAccount}, IFSC {company.bankIfsc}</section>}
      <footer className="sig">For <b>{company.name}</b><br /><br /><br />Authorised signatory</footer>
    </article>
  );
}
