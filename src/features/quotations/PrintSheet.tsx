import { amountInWords, formatINR } from '../../domain/money';
import type { Quotation } from '../../domain/types';
import { fmtDate } from '../../firebase/data';
import type { CompanyProfile } from '../settings/useCompany';

export type PrintMode = 'detailed' | 'summary';

/** Printed from the stored (frozen) document only: detailed and summary are two views of one snapshot. */
export function PrintSheet({ q, company, mode }: { q: Quotation; company: CompanyProfile; mode: PrintMode }) {
  const gst = q.gst.enabled;
  const t = q.totals;
  const kw = q.variables.systemKw;
  return (
    <article className="sheet">
      {q.status === 'draft' && <div className="watermark">DRAFT</div>}
      <header className="sheet-head">
        <div><h1>{company.name}</h1><div>{company.address}</div>
          <div>{[company.phone, company.email].filter(Boolean).join(' · ')}</div>
          {gst && company.gstin && <div>GSTIN: {company.gstin}</div>}</div>
        <div className="right"><h2>QUOTATION</h2>
          <div><b>{q.number ?? 'Draft'}</b></div>
          <div>Date: {fmtDate(q.issuedAt ?? q.createdAt, false)}</div>
          {q.validUntil && <div>Valid until: {fmtDate(q.validUntil, false)}</div>}</div>
      </header>
      <section className="billto"><b>To:</b> {q.customerSnapshot.name}{q.customerSnapshot.companyName ? `, ${q.customerSnapshot.companyName}` : ''}
        <div>{q.customerSnapshot.address}</div>
        <div>{[q.customerSnapshot.phone, q.customerSnapshot.email].filter(Boolean).join(' · ')}</div>
        {gst && q.customerSnapshot.gstin && <div>GSTIN: {q.customerSnapshot.gstin}</div>}</section>

      {mode === 'detailed' ? (<>
        <table className="items"><thead><tr><th>#</th><th>Description</th>{gst && <th>HSN</th>}<th className="r">Qty</th><th>Unit</th>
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
          <p>Supply, installation and commissioning of {kw ? <b>{kw} kW </b> : ''}solar power system as per scope discussed.</p>
          <p className="big">Total payable: <b>{formatINR(t.grandTotal)}</b>{gst ? ' (inclusive of GST)' : ''}</p>
        </section>)}
      <p className="words">{amountInWords(t.grandTotal)}</p>
      {q.notes && <section><b>Notes:</b><div className="pre">{q.notes}</div></section>}
      {q.terms && <section><b>Terms and conditions:</b><div className="pre">{q.terms}</div></section>}
      {(company.bankName || company.bankAccount) && <section className="bank"><b>Bank details:</b> {company.bankName} · A/c {company.bankAccount} · IFSC {company.bankIfsc}</section>}
      <footer className="sig">For {company.name}<br /><br />Authorised signatory</footer>
    </article>
  );
}
