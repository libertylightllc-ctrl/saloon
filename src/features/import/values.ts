/** Single values from a file. Each one is read or refused with a reason; nothing is guessed. */
import { normalizePhone } from '@/lib/phone';

export type ValueProblem = 'phone_excel' | 'invalid_phone' | 'invalid_email' | 'invalid_birthday' | 'invalid_time' | 'invalid_amount' | 'invalid_duration';
export type Value<T> = { value: T | null; problem?: ValueProblem };

/** ٠١٢ (Arabic), ۰۱۲ (Persian, Urdu) and ०१२ (Hindi) as 012; hidden direction marks and odd spaces go. */
export const latinDigits = (v: string) =>
  v
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .trim();

/** "9.71E+11": Excel has thrown the last digits away. */
export const excelDamaged = (v: string) => /^\+?\d+([.,]\d+)?e\+?\d+$/i.test(latinDigits(v));

export function readPhone(raw: string, country: string | null, dialCode = ''): Value<string> {
  let v = latinDigits(raw).replace(/^['’=]+/, '').replace(/^"|"$/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\.0+$/, '');
  if (!v) return { value: null };
  if (excelDamaged(v)) return { value: null, problem: 'phone_excel' };
  const code = latinDigits(dialCode).replace(/\D/g, '').replace(/^00/, '');
  if (code && !/^(\+|00)/.test(v)) v = `+${code} ${v.replace(/^0/, '')}`;
  const result = normalizePhone(v, country);
  // "00000 00001": no country's code starts with 0.
  if (result.ok && result.phone?.startsWith('+0')) return { value: null, problem: 'invalid_phone' };
  return result.ok ? { value: result.phone } : { value: null, problem: 'invalid_phone' };
}

export function readEmail(raw: string): Value<string> {
  const v = raw.trim().toLowerCase();
  if (!v || v === '-') return { value: null };
  return v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? { value: v } : { value: null, problem: 'invalid_email' };
}

export type DayOrder = 'dmy' | 'mdy';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n: number) => String(n).padStart(2, '0');
const real = (y: number, m: number, d: number) => {
  const day = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2100 && day.getUTCMonth() === m - 1 && day.getUTCDate() === d ? `${y}-${two(m)}-${two(d)}` : null;
};
const SHORT = /^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4}|\d{2})(?!\d)/;

/** Day or month first, from the dates themselves: one with 13 or more tells. 'ask' when none does, null without such dates. */
export function dayOrder(values: readonly string[]): DayOrder | 'ask' | null {
  let dmy = 0;
  let mdy = 0;
  let unclear = 0;
  for (const raw of values) {
    const m = SHORT.exec(latinDigits(raw));
    if (!m) continue;
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a > 12 && b <= 12) dmy++;
    else if (b > 12 && a <= 12) mdy++;
    else if (a !== b) unclear++;
  }
  if (dmy && !mdy) return 'dmy';
  if (mdy && !dmy) return 'mdy';
  return dmy || mdy || unclear ? 'ask' : null;
}

/** A day as 2026-04-03. A birthday without a year ("3 April") gets 1904, which Saloqo shows without a year. */
export function readDay(raw: string, order: DayOrder, birthday = false): string | null {
  const v = latinDigits(raw).toLowerCase().replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/, '');
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(v);
  if (m) return real(Number(m[1]), Number(m[2]), Number(m[3]));
  m = SHORT.exec(v);
  if (m) {
    // "90" is 1990 for a birthday; for anything else 26 is 2026.
    const short = Number(m[3]);
    const year = m[3]!.length === 4 ? short : birthday && short > new Date().getUTCFullYear() % 100 ? 1900 + short : 2000 + short;
    return order === 'dmy' ? real(year, Number(m[2]), Number(m[1])) : real(year, Number(m[1]), Number(m[2]));
  }
  const word = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?(?:[\s-]+(\d{4}))?(?!\d)/.exec(v);
  const wordFirst = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?(?:\s+(\d{4}))?(?!\d)/.exec(v);
  const [day, month, year] = word ? [word[1], word[2], word[3]] : wordFirst ? [wordFirst[2], wordFirst[1], wordFirst[3]] : [];
  const at = month ? MONTHS.indexOf(month.slice(0, 3)) : -1;
  if (at < 0 || (!year && !birthday)) return null;
  return real(year ? Number(year) : 1904, at + 1, Number(day));
}

/** Day and month only: the year is read to check the date, and never kept (1904 stands for no year). */
export function readBirthday(raw: string, order: DayOrder): Value<string> {
  if (!raw.trim() || raw.trim() === '-') return { value: null };
  const day = readDay(raw, order, true);
  return day && day <= new Date().toISOString().slice(0, 10) ? { value: `1904${day.slice(4)}` } : { value: null, problem: 'invalid_birthday' };
}

/** "2:30 PM", "14:30:00", "2.30pm", "٢:٣٠ م" as 14:30. */
export function readTime(raw: string): string | null {
  const m = /(?:^|[\s,T])(\d{1,2})(?:[:.](\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*(a\.?m\.?|p\.?m\.?|ص|م)?(?:z|\s|$|[-–])/i.exec(` ${latinDigits(raw)} `);
  if (!m || (m[2] === undefined && !m[3])) return null;
  let hour = Number(m[1]);
  const half = m[3]?.toLowerCase();
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half.startsWith('p') || half === 'م' ? 12 : 0);
  }
  return hour <= 23 && Number(m[2] ?? 0) <= 59 ? `${two(hour)}:${m[2] ?? '00'}` : null;
}

/** The time after the day in one cell: "03/04/2026 14:30", "2026-04-03T14:30:00". */
export const timePart = (raw: string) => readTime(latinDigits(raw).replace(/^.*?(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[/.\-\s]\d{1,2}[/.\-\s]\d{2,4}|\d{4})[,T\s]*/i, ' '));

const CURRENCIES: [string, RegExp][] = [
  ['AED', /aed|dhs?\b|د\.?إ|درهم/i], ['SAR', /sar\b|ر\.?س/i], ['QAR', /qar|ر\.?ق/i], ['KWD', /kwd|د\.?ك/i], ['BHD', /bhd|د\.?ب/i],
  ['OMR', /omr|ر\.?ع/i], ['INR', /inr|₹/i], ['GBP', /gbp|£/i], ['EUR', /eur|€/i], ['PKR', /pkr/i], ['USD', /usd|us\$/i],
];
/** The currency a price or heading names, if it does. A bare "$" or "Rs" is shared by many, so it says nothing. */
export const readCurrency = (raw: string) => CURRENCIES.find(([, words]) => words.test(raw))?.[0] ?? null;

/** "AED 1,250.50" or "1.250,50" in minor units (fils): whole numbers only, never through a decimal number. */
export function readPrice(raw: string, decimals = 2): Value<number> {
  let v = latinDigits(raw).replace(/\u066b/g, '.').replace(/\u066c/g, ',');
  if (/^(free|مجانا|مجاني)$/i.test(v)) return { value: 0 };
  v = v.replace(/^from\s+/i, '').replace(/[^\d.,-]/g, '').replace(/^[.,]+|[.,]+$/g, '');
  if (!v) return raw.trim() ? { value: null, problem: 'invalid_amount' } : { value: null };
  const at = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','));
  const after = at < 0 ? '' : v.slice(at + 1);
  const mark = v[at];
  const both = v.includes('.') && v.includes(',');
  // The last mark is the decimal one, unless it stands before exactly three digits as in 1,250 or comes more than once.
  const decimal = at >= 0 && (both || after.length !== 3 || decimals === 3) && v.split(mark!).length === 2;
  const whole = (decimal ? v.slice(0, at) : v).replace(/[.,]/g, '');
  const part = decimal ? after : '';
  if (!/^\d{1,9}$/.test(whole || '0') || !/^\d*$/.test(part) || /[1-9]/.test(part.slice(decimals))) return { value: null, problem: 'invalid_amount' };
  if (!decimal && at >= 0 && !/^\d{1,3}([.,]\d{2,3})*[.,]\d{3}$/.test(v)) return { value: null, problem: 'invalid_amount' };
  return { value: Number(`${whole || '0'}${part.slice(0, decimals).padEnd(decimals, '0')}`) };
}

/** Minutes: "45", "45 min", "1h 30min", "1:30", "1.5 hours". */
export function readMinutes(raw: string): Value<number> {
  const v = latinDigits(raw).toLowerCase();
  if (!v) return { value: null };
  let n: number | null = null;
  let m = /^(\d{1,3})\s*(m|min|mins|minutes?|دقيقة|دقائق)?$/.exec(v);
  if (m) n = Number(m[1]);
  else if ((m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(v))) n = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(\d{1,2})(?:[.,](\d{1,2}))?\s*(?:h|hr|hrs|hours?|ساعة)\s*(?:(\d{1,2})\s*(?:m|min|mins|minutes?)?)?$/.exec(v)))
    n = Number(m[1]) * 60 + (m[2] ? Math.round((Number(m[2]) * 60) / 10 ** m[2].length) : 0) + Number(m[3] ?? 0);
  return n !== null && n >= 5 && n <= 600 ? { value: n } : { value: null, problem: 'invalid_duration' };
}

/** Only a clear yes is a yes. */
export const readYes = (raw: string) => /^(yes|y|true|1|on|opted in|subscribed|نعم|हाँ|हां|ہاں|oui|si|sí|sim)$/i.test(latinDigits(raw));
/** Tags in one cell: "VIP, Summer; Bride". */
export const readTags = (raw: string) => [...new Set(raw.split(/[,;|\n،]/).map((t) => t.trim()).filter(Boolean))].map((t) => [...t].slice(0, 30).join('')).slice(0, 20);
