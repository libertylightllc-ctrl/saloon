/**
 * Receipt numbers (brief B9): per branch, in order with no gaps (the database counts them inside the sale), with the
 * branch's prefix. Credit notes have their own series. India restarts every 1 April and allows 16 characters at most,
 * prefix included. The database's receipt_number() writes the same numbers.
 *
 *   Elsewhere: DXB-000123 · CN-DXB-000004
 *   India:     BLR/2627/00123 · CN/BLR/2627/0004
 */
export type ReceiptSeries = 'sale' | 'credit';

export const INDIA_MAX_LENGTH = 16;

export class ReceiptNumberTooLong extends Error {
  constructor(public readonly receiptNo: string) {
    super('receipt_number_too_long');
  }
}

/** The counting period: India's financial year ("2627" from 1 April 2026), else one series for ever ("all"). */
export function receiptPeriod(country: string, date: string): string {
  if (country !== 'IN') return 'all';
  const year = Number(date.slice(0, 4));
  const start = Number(date.slice(5, 7)) >= 4 ? year : year - 1;
  const yy = (n: number) => String(n % 100).padStart(2, '0');
  return `${yy(start)}${yy(start + 1)}`;
}

export function formatReceiptNo(o: {
  country: string;
  prefix: string | null | undefined;
  seq: number;
  series: ReceiptSeries;
  period: string;
}): string {
  const prefix = (o.prefix ?? '').trim() || null;
  const credit = o.series === 'credit' ? 'CN' : null;
  if (o.country === 'IN') {
    const digits = String(o.seq).padStart(o.series === 'credit' ? 4 : 5, '0');
    const no = [credit, prefix, o.period, digits].filter(Boolean).join('/');
    if (no.length > INDIA_MAX_LENGTH) throw new ReceiptNumberTooLong(no);
    return no;
  }
  return [credit, prefix, String(o.seq).padStart(6, '0')].filter(Boolean).join('-');
}

/** A branch's prefix: letters and digits, 1–6 characters (India: 3, so credit notes fit in 16). */
export function prefixProblem(prefix: string, country: string): 'invalid' | 'too_long' | null {
  if (!/^[A-Z0-9]{1,6}$/.test(prefix)) return 'invalid';
  if (country === 'IN' && prefix.length > 3) return 'too_long';
  return null;
}

/** A prefix from the branch's name: "Al Barsha Gents" → "ABG"; "Downtown" → "DOW". */
export function prefixFromName(name: string): string {
  const words = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const initials = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 3);
  return initials.toUpperCase().slice(0, 3) || 'S';
}
