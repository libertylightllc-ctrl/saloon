/**
 * Asking for a Google review on receipts (Release 2 Part B, the owner, 16 Dec 2026). Each branch keeps its own Google
 * review link; a receipt carries one neutral line and a QR code to it, at most once every 90 days per customer. The
 * database decides a sale the first time its receipt is printed, shared or sent, and keeps the answer on the sale, so
 * every later copy is the same (migration 162). The wording is fixed: no gifts, discounts, stars or "rate us".
 */
import makeQr from 'qrcode-generator';

import type { ReceiptLinks } from '@/features/tax/printDoc';
import { supabase } from '@/lib/supabase';

/** Google's own review links only (the same rule as the database's google_review_link). */
const REVIEW_LINK =
  /^https:\/\/(g\.page\/|maps\.app\.goo\.gl\/|search\.google\.com\/local\/writereview\?|(www\.)?google\.com\/maps[/?])[^\s"'<>\\]+$/i;

export const REVIEW_LINK_MAX = 300;

/** The link tidied ("https://" added, http made https), or null when it is blank or not one of Google's. */
export function tidyReviewLink(input: string | null | undefined): string | null {
  const value = (input ?? '').trim();
  if (!value) return null;
  const url = `https://${value.replace(/^https?:\/\//i, '')}`;
  return url.length <= REVIEW_LINK_MAX && REVIEW_LINK.test(url) ? url : null;
}

/** The QR code to the link, and its width in modules with the white edge (for its printed size). */
export function reviewQr(url: string): { svg: string; modules: number } {
  const qr = makeQr(0, 'M');
  qr.addData(url);
  qr.make();
  return { svg: qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true }), modules: qr.getModuleCount() + 4 };
}

/**
 * The WhatsApp sentence, ending with the link exactly as saved. Right-to-left languages wrap each value in invisible
 * direction marks (src/lib/i18n); a phone may take the closing mark for part of the link, so the link goes in bare, as
 * the PDF line's does.
 */
export function reviewSentence(t: (key: string, values?: Record<string, unknown>) => string, url: string): string {
  return t('receipt.reviewAsk', { link: url }).replace(`\u2068${url}\u2069`, url);
}

/** The customer's card and gift card pages this sale's receipt leads to; never stops a receipt. */
export async function receiptPageLinks(saleId: string): Promise<ReceiptLinks | null> {
  try {
    const { data, error } = await supabase.rpc('receipt_links', { p_sale: saleId });
    return error ? null : (data as ReceiptLinks | null);
  } catch {
    return null;
  }
}

/**
 * The review link this sale's receipt carries, or null. Never stops a receipt: if the question fails (no connection),
 * the receipt goes without the line.
 */
export async function receiptReviewLink(saleId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.rpc('receipt_review_link', { p_sale: saleId });
    if (error) return null;
    return tidyReviewLink(data);
  } catch {
    return null;
  }
}
