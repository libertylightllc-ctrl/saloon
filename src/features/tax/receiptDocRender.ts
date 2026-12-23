/**
 * A laid-out receipt (receiptDoc.ts) drawn as HTML for print and PDF (80 mm, 58 mm or A4, receiptPaper.ts) and as
 * WhatsApp text. Same look as the receipts before tax by country; only what is printed changed.
 */
import { escapeHtml as escape } from '@/lib/exportFile';
import { labelled } from '@/lib/punctuation';
import { paperCss, reviewQrMm, rollPage, type ReceiptPaper } from '@/features/sales/receiptPaper';
import { neutrals } from '@/theme';

import type { ReceiptDoc } from './receiptDoc';

export interface DocLook {
  paper?: ReceiptPaper;
  /** The salon's logo as a data: link, or null. */
  logo?: string | null;
  /** A QR code to print (a fiscal service's, Part D), or null. */
  qr?: { text: string; svg: string } | null;
  /** The Google review line and its QR code (Release 2 Part B), or null. */
  review?: ReviewBlock | null;
  /** The customer's card and the gift cards sold: a small QR code to each page (prepaid clarity). */
  pages?: ReviewBlock[];
  ink: string;
  muted: string;
  line: string;
}

/**
 * The Google review block, after the thanks line and apart from any tax QR code: a dashed line, then its own words
 * (each receipt language on its own line) above its QR code, so nobody mistakes one code for the other.
 */
export interface ReviewBlock {
  url: string;
  svg: string;
  /** The QR code's width in modules with its white edge. */
  modules: number;
  lines: string[];
}

/** Only a picture the app made itself goes on the receipt. */
const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function docHtml(doc: ReceiptDoc, look: DocLook): string {
  const row = (label: string, value: string, strong = false, sub: string | null = null) =>
    `<tr${strong ? ' class="strong"' : ''}><td>${escape(label)}${sub ? `<div class="sub">${escape(sub)}</div>` : ''}</td>` +
    `<td class="num">${escape(value)}</td></tr>`;
  const paper = look.paper ?? 'a4';
  return `<!doctype html><html dir="${doc.rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<style>
  body { font-family: -apple-system, Roboto, "Segoe UI", sans-serif; color: ${look.ink}; margin: 24px; font-size: 13px; }
  h1 { font-size: 18px; margin: 0 0 4px; } .muted { color: ${look.muted}; }
  .title { font-weight: 700; font-size: 15px; margin: 12px 0 2px; } .notice { font-weight: 700; margin: 4px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  td { padding: 4px 0; border-bottom: 1px solid ${look.line}; vertical-align: top; }
  td.num { text-align: end; direction: ltr; unicode-bidi: isolate; white-space: nowrap; padding-inline-start: 8px; }
  .sub { color: ${look.muted}; font-size: 0.85em; }
  tr.strong td { font-weight: 700; font-size: 15px; border-bottom: 0; padding-top: 8px; }
  .logo { display: block; max-width: 60%; max-height: 80px; margin: 0 auto 12px; }
  .qr { width: 120px; margin: 16px auto 0; } .qr svg { width: 100%; height: auto; display: block; }
  .notes p { margin: 6px 0; }
  .review { margin-top: 14px; padding-top: 12px; border-top: 1px dashed ${look.line}; text-align: center; }
  .review a { color: inherit; text-decoration: none; display: block; }
  .review-line { font-weight: 600; margin-bottom: 8px; } .review-qr { margin: 0 auto; }
  .page-link { margin-top: 12px; text-align: center; } .page-link a { color: inherit; text-decoration: none; }
  .review-qr svg { width: 100%; height: auto; display: block; }
  ${paperCss(paper, neutrals.ink)}
</style></head><body data-paper="${paper}">
<header>
${look.logo && LOGO.test(look.logo) ? `<img class="logo" src="${escape(look.logo)}" alt="">` : ''}
<h1>${escape(doc.seller.name)}</h1>
${doc.seller.lines.map((l) => `<div class="muted">${escape(l)}</div>`).join('\n')}
</header>
<div class="title">${escape(doc.title)}</div>
${doc.notice ? `<div class="notice">${escape(doc.notice)}</div>` : ''}
<div class="muted">${doc.meta.map(escape).join('<br>')}</div>
${doc.buyer.length ? `<p>${doc.buyer.map(escape).join('<br>')}</p>` : ''}
<table>${doc.items.map((i) => row(i.name, i.amount, false, i.sub)).join('')}
${doc.totals.map((r) => row(r.label, r.value, r.strong)).join('')}</table>
${doc.notes.length ? `<div class="notes">${doc.notes.map((n) => `<p>${escape(n)}</p>`).join('')}</div>` : ''}
${(look.pages ?? []).map((p) => pageHtml(p, paper)).join('\n')}
${look.qr ? `<div class="qr" data-qr="${escape(look.qr.text)}">${look.qr.svg}</div>` : ''}
<p class="muted thanks">${escape(doc.thanks)}</p>
${look.review ? reviewHtml(look.review, paper) : ''}
</body></html>`;
}

function reviewHtml(r: ReviewBlock, paper: ReceiptPaper): string {
  const url = escape(r.url);
  return `<div class="review" data-review="${url}"><a href="${url}" target="_blank" rel="noopener noreferrer">
<div class="review-line">${r.lines.map((l) => `<div dir="auto">${escape(l)}</div>`).join('')}</div>
<div class="review-qr" style="width: ${reviewQrMm(paper, r.modules)}mm">${r.svg}</div></a></div>`;
}

function pageHtml(p: ReviewBlock, paper: ReceiptPaper): string {
  const url = escape(p.url);
  return `<div class="page-link" data-page="${url}"><a href="${url}" target="_blank" rel="noopener noreferrer">
${p.lines.map((l) => `<div dir="auto">${escape(l)}</div>`).join('')}
<div class="review-qr" style="width: ${reviewQrMm(paper, p.modules)}mm">${p.svg}</div></a></div>`;
}

/** The phone PDF's page for a roll (as long as this receipt); null on A4. */
export function docPage(doc: ReceiptDoc, look: Pick<DocLook, 'paper' | 'logo' | 'qr' | 'review' | 'pages'>) {
  const rows =
    doc.seller.lines.length + doc.meta.length + doc.buyer.length + doc.notes.length + (doc.notice ? 1 : 0) + 4 +
    doc.items.reduce((n, i) => n + (i.sub ? 2 : 1), 0) + doc.totals.length;
  const paper = look.paper ?? 'a4';
  const review = look.review ? { mm: reviewQrMm(paper, look.review.modules), lines: look.review.lines.length * 2 } : null;
  const pages = (look.pages ?? []).map((p) => ({ mm: reviewQrMm(paper, p.modules), lines: p.lines.length * 2 }));
  return rollPage(paper, { rows, logo: Boolean(look.logo), qr: Boolean(look.qr), review, pages });
}

/**
 * The same receipt as WhatsApp text; `link`: the receipt as a PDF; `review`: the Google review sentence, which ends the
 * message in place of the thanks line (it starts with its own thanks, so the customer isn't thanked twice).
 */
export function docText(
  doc: ReceiptDoc,
  link?: { label: string; url: string } | null,
  review?: string | null,
  pages: { label: string; url: string }[] = [],
): string {
  return [
    `*${doc.seller.name}*`,
    ...doc.seller.lines,
    '',
    `*${doc.title}*`,
    ...(doc.notice ? [doc.notice] : []),
    ...doc.meta,
    ...(doc.buyer.length ? ['', ...doc.buyer] : []),
    '',
    ...doc.items.flatMap((i) => [`${i.name} — ${i.amount}`, ...(i.sub ? [`   ${i.sub}`] : [])]),
    ...doc.totals.map((r) => (r.strong ? `*${labelled(r.label, r.value, doc.language)}*` : labelled(r.label, r.value, doc.language))),
    ...(doc.notes.length ? ['', ...doc.notes] : []),
    '',
    ...pages.map((p) => `${p.label} ${p.url}`),
    ...(pages.length && !link ? [''] : []),
    ...(link ? [`${link.label} ${link.url}`, ''] : []),
    review ?? doc.thanks,
  ].join('\n');
}
