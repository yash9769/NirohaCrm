import { describe, expect, it } from 'vitest';
import { fyLabel, price, standard_v1, type LineInput, type PricingInput } from '../../src/engine';

const line = (o: Partial<LineInput> = {}): LineInput => ({
  componentId: 'c', name: 'x', unit: 'nos', gstRate: 12, qty: 1, catalogRate: 100000, catalogRev: 1, rate: 100000, ...o,
});
const input = (lines: LineInput[], o: Partial<PricingInput> = {}): PricingInput => ({
  lines, discountPaise: 0, gst: { enabled: false, mode: 'intra' }, variables: {}, ...o,
});

describe('standard_v1', () => {
  it('sums qty x rate without GST', () => {
    const r = standard_v1(input([line({ qty: 10, rate: 1800000, catalogRate: 1800000 }), line({ qty: 1, rate: 500000, catalogRate: 500000 })]));
    expect(r.totals).toMatchObject({ subtotal: 18500000, discount: 0, taxable: 18500000, cgst: 0, sgst: 0, igst: 0, roundOff: 0, grandTotal: 18500000 });
  });
  it('handles decimal quantities in integer paise', () => {
    expect(standard_v1(input([line({ qty: 5.5, rate: 333333, catalogRate: 333333 })])).lines[0].amount).toBe(1833332); // 1833331.5 rounds half up
  });
  it('flags overridden rates', () => {
    const r = standard_v1(input([line({ rate: 90000 })]));
    expect(r.lines[0].rateSource).toBe('override');
    expect(standard_v1(input([line()])).lines[0].rateSource).toBe('catalog');
  });
  it('intra-state GST splits into equal CGST/SGST; odd paise go to SGST', () => {
    const r = standard_v1(input([line({ rate: 100001, catalogRate: 100001, gstRate: 5 })], { gst: { enabled: true, mode: 'intra' } }));
    const { cgst, sgst, igst } = r.totals;
    expect(igst).toBe(0);
    expect(cgst + sgst).toBe(r.lines[0].tax);
    expect(sgst - cgst).toBeLessThanOrEqual(1);
  });
  it('inter-state GST goes to IGST only', () => {
    const r = standard_v1(input([line({ rate: 1000000, catalogRate: 1000000 })], { gst: { enabled: true, mode: 'inter' } }));
    expect(r.totals).toMatchObject({ cgst: 0, sgst: 0, igst: 120000, grandTotal: 1120000 });
  });
  it('mixed GST rates are taxed per line', () => {
    const r = standard_v1(input([line({ rate: 1000000, gstRate: 12 }), line({ rate: 1000000, gstRate: 18 })], { gst: { enabled: true, mode: 'inter' } }));
    expect(r.totals.igst).toBe(120000 + 180000);
  });
  it('discount reduces the taxable value, proportionally, summing exactly', () => {
    const r = standard_v1(input([line({ rate: 33333 }), line({ rate: 33333 }), line({ rate: 33334 })],
      { discountPaise: 10001, gst: { enabled: true, mode: 'intra' } }));
    expect(r.totals.discount).toBe(10001);
    expect(r.lines.reduce((a, l) => a + l.taxable, 0)).toBe(r.totals.taxable);
    expect(r.totals.taxable).toBe(100000 - 10001);
  });
  it('discount cannot exceed the subtotal or go negative', () => {
    expect(standard_v1(input([line()], { discountPaise: 99999999 })).totals.discount).toBe(100000);
    expect(standard_v1(input([line()], { discountPaise: -5 })).totals.discount).toBe(0);
  });
  it('rounds the grand total to a whole rupee and records the round-off', () => {
    const r = standard_v1(input([line({ rate: 100049, catalogRate: 100049 })]));
    expect(r.totals.grandTotal % 100).toBe(0);
    expect(r.totals.roundOff).toBe(-49);
  });
  it('INVARIANTS the Firestore rules rely on hold for many random inputs', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 500; n++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () =>
        line({ qty: Math.round(rnd() * 5000) / 100 + 0.01, rate: 1 + Math.floor(rnd() * 5_000_000), catalogRate: 1, gstRate: [0, 5, 12, 18, 28, 2.5][Math.floor(rnd() * 6)] }));
      const mode = rnd() < 0.5 ? 'intra' : 'inter';
      const gstOn = rnd() < 0.7;
      const t = standard_v1(input(lines, { discountPaise: Math.floor(rnd() * 200000), gst: { enabled: gstOn, mode } })).totals;
      expect(t.taxable).toBe(t.subtotal - t.discount);                              // rules: taxable == subtotal - discount
      expect(t.grandTotal).toBe(t.taxable + t.cgst + t.sgst + t.igst + t.roundOff);   // rules: grand total arithmetic
      expect(Math.abs(t.roundOff)).toBeLessThanOrEqual(100);                         // rules: roundOff bound
      expect(Number.isInteger(t.grandTotal) && t.grandTotal >= 0).toBe(true);
      if (!gstOn) expect(t.cgst + t.sgst + t.igst).toBe(0);                          // rules: GST off => no tax
      if (mode === 'intra') expect(t.igst).toBe(0); else expect(t.cgst + t.sgst).toBe(0);
    }
  });
});

describe('registry + financial year', () => {
  it('price() dispatches by id and rejects unknown formulas', () => {
    expect(price('standard_v1', input([line()])).totals.grandTotal).toBe(100000);
    expect(() => price('nope', input([line()]))).toThrow();
  });
  it('fyLabel follows the Indian April-March year', () => {
    expect(fyLabel(new Date(2026, 3, 1))).toBe('2026-27');
    expect(fyLabel(new Date(2027, 2, 31))).toBe('2026-27');
    expect(fyLabel(new Date(2026, 11, 3))).toBe('2026-27');
    expect(fyLabel(new Date(2099, 5, 1))).toBe('2099-00');
  });
});
