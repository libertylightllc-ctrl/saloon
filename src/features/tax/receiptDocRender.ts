/**
 * A laid-out receipt (receiptDoc.ts) drawn as HTML for print and PDF (80 mm, 58 mm or A4, receiptPaper.ts) and as
 * WhatsApp text. Same look as the receipts before tax by country; only what is printed changed.
 */
import { escapeHtml as escape } from '@/lib/exportFile';
import { labelled } from '@/lib/punctuation';
import { paperCss, rollPage, type ReceiptPaper } from '@/features/sales/receiptPaper';
import { neutrals } from '@/theme';

import type { ReceiptDoc } from './receiptDoc';

export interface DocLook {
  paper?: ReceiptPaper;
  /** The salon's logo as a data: link, or null. */
  logo?: string | null;
  /** A QR code to print (a fiscal service's, Part D), or null. */
  qr?: { text: string; svg: string } | null;
  ink: string;
  muted: string;
  line: string;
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
${look.qr ? `<div class="qr" data-qr="${escape(look.qr.text)}">${look.qr.svg}</div>` : ''}
<p class="muted thanks">${escape(doc.thanks)}</p>
</body></html>`;
}

/** The phone PDF's page for a roll (as long as this receipt); null on A4. */
export function docPage(doc: ReceiptDoc, look: Pick<DocLook, 'paper' | 'logo' | 'qr'>) {
  const rows =
    doc.seller.lines.length + doc.meta.length + doc.buyer.length + doc.notes.length + (doc.notice ? 1 : 0) + 4 +
    doc.items.reduce((n, i) => n + (i.sub ? 2 : 1), 0) + doc.totals.length;
  return rollPage(look.paper ?? 'a4', { rows, logo: Boolean(look.logo), qr: Boolean(look.qr) });
}

/** The same receipt as WhatsApp text; `link`: the receipt as a PDF. */
export function docText(doc: ReceiptDoc, link?: { label: string; url: string } | null): string {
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
    ...(link ? [`${link.label} ${link.url}`, ''] : []),
    doc.thanks,
  ].join('\n');
}
