/**
 * Customer numbers (Release 3.1, part H 27; choice 1): one number per customer, per salon, never reused, shown as
 * "C-0042" in every language, like sale numbers. Latin letters and digits only: on a right-to-left screen the line
 * reads "C-0042" too (the digits take the direction of the C before them), and inside a translated sentence i18n
 * already isolates each value.
 */

import { showPhone } from '@/lib/phone';

/** C-0042: at least four digits, more after 9,999 (C-12345). As customer_no in the database. */
export function customerNo(n: number): string {
  return `C-${String(Math.trunc(n)).padStart(4, '0')}`;
}

/**
 * The number inside a right-to-left sentence ("… يخص Mariam Saleh (C-0001)."): a word joiner after the hyphen, so a
 * narrow screen never breaks it into "C-" and "0001", which also scrambled the brackets round it. Invisible.
 */
export function customerNoInText(n: number, rtl: boolean): string {
  return rtl ? customerNo(n).replace('-', '-\u2060') : customerNo(n);
}

/** The largest number a search sends to the database (an int there). */
const MAX = 2_147_483_647;

/**
 * The customer number a search could mean: "C-0042", "c42", "C 42", "#42", "0042" or "42" → 42. Null for anything else
 * (a name, a phone with + or spaces, 0, or a number too long to be a customer's).
 */
export function parseCustomerNo(text: string): number | null {
  const m = /^\s*(?:c\s*-?\s*|#\s*)?(\d{1,10})\s*$/i.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= MAX ? n : null;
}

/** Whether the text names a customer number with its C ("C-0042", "c42"): then it is only a number, not a name. */
export function isPrefixedNo(text: string): boolean {
  return /^\s*(?:c|#)/i.test(text) && parseCustomerNo(text) !== null;
}

/**
 * "C-0042 · +971 50 123 4567" (or "C-0042 · No phone"). A stylist's own client (`own`) never says No Phone: their
 * phone shows only when the owner allows, so a missing phone may just be hidden. `country` is the salon's.
 */
export function customerLine(
  c: { number?: number | null; phone: string | null },
  noPhone: string,
  country: string | null | undefined,
  own = false,
): string | undefined {
  const phone = showPhone(c.phone, country) || (c.number && !own ? noPhone : null);
  const parts = [c.number ? customerNo(c.number) : null, phone].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}
