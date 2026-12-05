/**
 * Quotation pricing engine. Pure, dependency-free, integer paise only.
 *
 * FORMULA SLOT: the client's real formula is not known yet. `standard_v1` below is a clearly
 * labelled DEFAULT (sum of qty x rate, discount, GST, round to whole rupee). When the client's
 * logic arrives it is added as a new entry in FORMULAS (e.g. `niroha_v1`); quotations store the
 * formula id/version they were priced with, so old quotations never change.
 */
export type GstMode = 'intra' | 'inter';

export interface LineInput {
  componentId: string; name: string; unit: string; hsn?: string; gstRate: number; qty: number;
  catalogRate: number; catalogRev: number;
  /** Rate actually used (paise). Differs from catalogRate only when an admin overrides it. */
  rate: number;
}
export interface PricingInput {
  lines: LineInput[];
  discountPaise: number;
  gst: { enabled: boolean; mode: GstMode };
  /** Free variables (e.g. systemKw). Unused by standard_v1; available to client formulas. */
  variables: Record<string, number | string>;
}
export interface PricedLine extends LineInput {
  rateSource: 'catalog' | 'override'; amount: number; taxable: number; tax: number;
}
export interface Totals {
  subtotal: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number;
  roundOff: number; grandTotal: number;
}
export interface PricingResult { lines: PricedLine[]; totals: Totals }
export interface FormulaRef { id: string; version: number; definition: { type: string; note?: string } }

export type FormulaFn = (input: PricingInput) => PricingResult;

const bp = (pct: number) => Math.round(pct * 100); // percent -> basis points (2.5% = 250)

export const standard_v1: FormulaFn = (input) => {
  const base = input.lines.map((l) => ({ ...l, amount: Math.round(l.qty * l.rate) }));
  const subtotal = base.reduce((a, l) => a + l.amount, 0);
  const discount = Math.min(Math.max(0, Math.round(input.discountPaise)), subtotal);

  // Spread the discount over lines proportionally (largest-remainder so shares sum exactly).
  const shares = base.map((l) => (subtotal ? Math.floor((discount * l.amount) / subtotal) : 0));
  let left = discount - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0 && base.length; i = (i + 1) % base.length) {
    if (base[i].amount - shares[i] > 0) { shares[i] += 1; left -= 1; }
  }

  const lines: PricedLine[] = base.map((l, i) => {
    const taxable = l.amount - shares[i];
    const tax = input.gst.enabled ? Math.round((taxable * bp(l.gstRate)) / 10000) : 0;
    return { ...l, rateSource: l.rate === l.catalogRate ? 'catalog' : 'override', taxable, tax };
  });
  const taxable = subtotal - discount;
  const tax = lines.reduce((a, l) => a + l.tax, 0);
  const intra = input.gst.mode === 'intra';
  const cgst = input.gst.enabled && intra ? Math.floor(tax / 2) : 0;
  const sgst = input.gst.enabled && intra ? tax - cgst : 0;
  const igst = input.gst.enabled && !intra ? tax : 0;
  const exact = taxable + cgst + sgst + igst;
  const grandTotal = Math.round(exact / 100) * 100; // whole rupees
  return { lines, totals: { subtotal, discount, taxable, cgst, sgst, igst, roundOff: grandTotal - exact, grandTotal } };
};

export const STANDARD_REF: FormulaRef = {
  id: 'standard_v1', version: 1,
  definition: { type: 'standard', note: 'Default formula: sum of qty x rate, proportional discount, GST per line, round to whole rupee.' },
};

/** Registry of formulas by id. Add the client's formula here when received. */
export const FORMULAS: Record<string, FormulaFn> = { standard_v1 };

export function price(formulaId: string, input: PricingInput): PricingResult {
  const fn = FORMULAS[formulaId];
  if (!fn) throw new Error(`Unknown formula ${formulaId}`);
  return fn(input);
}

/** Indian financial year label for a date, e.g. 2026-12-03 -> "2026-27". */
export function fyLabel(d: Date): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
export const pad = (n: number, w = 4) => String(n).padStart(w, '0');
