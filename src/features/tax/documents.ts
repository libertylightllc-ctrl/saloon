/**
 * What a document is called, its tax number checks and the words in the salon's receipt language (brief B5, B7, B11).
 * Titles come from the country profile (and Quebec's region); receipts without tax and payment records use the app's
 * own words.
 */
import type { TaxMode } from './engine';
import type { TaxProfile, TaxRegion, Words } from './types';

export type DocumentKind = 'receipt' | 'full_invoice' | 'credit_note';

/** A title: the country's own words, or an app text key (receipt.receipt, receipt.paymentRecord…). */
export type Title = { words: Words } | { key: string };

export function documentTitle(
  profile: TaxProfile | null,
  region: TaxRegion | null,
  mode: TaxMode,
  kind: DocumentKind = 'receipt',
): Title {
  if (kind === 'credit_note') return { key: 'receipt.creditNote' };
  if (mode === 'payment_record' || !profile) return { key: 'receipt.paymentRecord' };
  if (mode === 'no_tax') return profile.unregistered_title ? { words: profile.unregistered_title } : { key: 'receipt.receipt' };
  if (kind === 'full_invoice') return { words: profile.full_invoice_title };
  return { words: region?.document_title ?? profile.document_title };
}

/** The word in a language, else English, else the first one given. */
export function wordIn(words: Words | null | undefined, language: string): string | null {
  if (!words) return null;
  return words[language] ?? words.en ?? Object.values(words)[0] ?? null;
}

/**
 * The words in the receipt's language, with the second language after a slash when it says something different
 * ("Reçu / Receipt"; "Tax Invoice / فاتورة ضريبية").
 */
export function bilingual(words: Words | null | undefined, language: string, second: string | null | undefined): string | null {
  const first = wordIn(words, language);
  const other = second ? wordIn(words, second) : null;
  return first && other && other !== first ? `${first} / ${other}` : first;
}

/** Canada's second number is Quebec's QST number: asked only there. Elsewhere, whenever the country has one. */
export const asksSecondTaxId = (country: string, region: string | null | undefined) => country !== 'CA' || region === 'QC';

/** A tax number that doesn't match its country's format: a warning only, it still saves (brief B7). */
export function taxIdWarning(value: string | null | undefined, pattern: string | null | undefined): boolean {
  const v = (value ?? '').trim();
  if (!v || !pattern) return false;
  try {
    return !new RegExp(pattern).test(v.toUpperCase());
  } catch {
    return false;
  }
}

/** Does this sale's total need the customer's details first (brief B6)? */
export function needsCustomerDetails(
  profile: TaxProfile | null,
  mode: TaxMode,
  total: number,
  customerTaxId?: string | null,
): boolean {
  const t = profile?.thresholds;
  if (mode !== 'tax' || !t || t.amount_minor == null || !t.op) return false;
  if (t.unless === 'customer_tax_id' && (customerTaxId ?? '').trim()) return false;
  return t.op === '>=' ? total >= t.amount_minor : total > t.amount_minor;
}
