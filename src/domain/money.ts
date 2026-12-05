/** Money is stored as integer paise. These helpers are the only place that converts. */
export function rupeesToPaise(input: string | number): number {
  const n = typeof input === 'number' ? input : Number(input.replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n < 0) throw new Error('Invalid amount');
  return Math.round(n * 100);
}
export function paiseToRupees(p: number): number { return p / 100; }
const fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export function formatINR(paise: number): string { return fmt.format(paise / 100); }
const fmt0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
/** Whole rupees, for headline figures. */
export function formatINR0(paise: number): string { return fmt0.format(Math.round(paise / 100)); }

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) { parts.push(`${ONES[Math.floor(n / 100)]} Hundred`); n %= 100; }
  if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '')); }
  else if (n > 0) parts.push(ONES[n]);
  return parts.join(' ');
}
/** "Rupees One Lakh Eighteen Thousand Only" in the Indian numbering system. */
export function amountInWords(paise: number): string {
  let r = Math.floor(paise / 100); const ps = paise % 100;
  if (r === 0 && ps === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(r / 10000000); r %= 10000000;
  const lakh = Math.floor(r / 100000); r %= 100000;
  const thousand = Math.floor(r / 1000); r %= 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (r) parts.push(below1000(r));
  let out = parts.length ? `Rupees ${parts.join(' ')}` : 'Rupees Zero';
  if (ps) out += ` and ${below1000(ps)} Paise`;
  return `${out} Only`;
}
