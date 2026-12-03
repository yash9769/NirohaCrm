/** Money is stored as integer paise. These helpers are the only place that converts. */
export function rupeesToPaise(input: string | number): number {
  const n = typeof input === 'number' ? input : Number(input.replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0) throw new Error('Invalid amount');
  return Math.round(n * 100);
}
export function paiseToRupees(p: number): number { return p / 100; }
const fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export function formatINR(paise: number): string { return fmt.format(paise / 100); }
