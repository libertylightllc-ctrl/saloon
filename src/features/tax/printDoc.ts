/**
 * Receipts and credit notes from their frozen copy, ready to print, share as PDF or send as WhatsApp text, in the
 * salon's receipt language(s) whatever language the app is in (brief B5). Sales from before tax by country have no
 * copy and keep the old receipt (sales/receipt.ts).
 */
import makeQr from 'qrcode-generator';

import { staffNames } from '@/features/sales/staff';
import { clockPattern } from '@/lib/clock';
import { formatAt, formatBusinessDate } from '@/lib/dates';
import { i18n, isLanguage, loadLanguage } from '@/lib/i18n';

import { buildCreditNoteDoc, buildReceiptDoc, type DocSale, type DocWords, type ReceiptDoc, type Translate } from './receiptDoc';
import { docHtml, docPage, docText, type DocLook } from './receiptDocRender';
import type { CreditNoteSnapshot, DocumentSnapshot, ReceiptSnapshot } from './snapshot';

export interface PrintedDoc {
  doc: ReceiptDoc;
  html: string;
  page: { width: number; height: number } | null;
  text: string;
}

/** The receipt's words: its language and its second one, loaded if the app isn't in them. */
export async function docWords(language: string, second: string | null): Promise<DocWords> {
  const pick = (l: string) => (isLanguage(l) ? l : 'en');
  for (const l of [language, second]) if (l) await loadLanguage(pick(l));
  const t = (l: string) => i18n.getFixedT(pick(l)) as unknown as Translate;
  return { t1: t(language), t2: second && pick(second) !== pick(language) ? t(second) : null };
}

/** A fiscal service's QR code (Part D), drawn for the receipt; null when there is none. */
export function qrOf(text: string | null | undefined): { text: string; svg: string } | null {
  if (!text) return null;
  const qr = makeQr(0, 'M');
  qr.addData(text);
  qr.make();
  return { text, svg: qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true }) };
}

function print(doc: ReceiptDoc, look: DocLook, link?: { label: string; url: string } | null): PrintedDoc {
  return { doc, html: docHtml(doc, look), page: docPage(doc, look), text: docText(doc, link) };
}

/** A sale as loaded with its lines, payments and staff (SALE_WITH_STAFF). */
export type SnapshotSale = Omit<DocSale, 'staff'> & {
  tax_snapshot: unknown;
  fiscal_qr?: string | null;
  employees: { full_name: string } | null;
  sale_lines: (DocSale['sale_lines'][number] & { employees: { full_name: string } | null })[];
};

export async function printReceipt(
  snap: ReceiptSnapshot,
  sale: SnapshotSale,
  look: Omit<DocLook, 'qr'>,
  link?: { key: string; url: string } | null,
): Promise<PrintedDoc> {
  const words = await docWords(snap.language, snap.language_2);
  const when = formatAt(sale.created_at, snap.time_zone, clockPattern('dd MMM yyyy HH:mm'), snap.language);
  const doc = buildReceiptDoc(snap, { ...sale, staff: staffNames(sale) || null }, words, when);
  return print(doc, { ...look, qr: qrOf(sale.fiscal_qr) }, link ? { label: words.t1(link.key), url: link.url } : null);
}

export async function printCreditNote(snap: CreditNoteSnapshot, createdAt: string, look: Omit<DocLook, 'qr'>): Promise<PrintedDoc> {
  const words = await docWords(snap.language, snap.language_2);
  const when = formatAt(createdAt, snap.time_zone, clockPattern('dd MMM yyyy HH:mm'), snap.language);
  const original = formatBusinessDate(snap.original_date, 'dd MMM yyyy', snap.language);
  return print(buildCreditNoteDoc(snap, words, when, original), look);
}

/** Which kind of frozen copy this is, for callers that hold either. */
export function isReceiptSnapshot(s: DocumentSnapshot | null): s is ReceiptSnapshot {
  return s !== null && s.kind !== 'credit_note';
}
