import { brand } from '@/config/brand';
import { isCurrency } from '@/lib/currencies';
import { escapeHtml as escape } from '@/lib/exportFile';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';

import type { Invoice } from './invoiceApi';

type Translate = (key: string, values?: Record<string, unknown>) => string;

export interface InvoicePrintContext {
  t: Translate;
  /** A date in the reader's language: "29 Nov 2026". */
  day: (date: string) => string;
  rtl: boolean;
  /** The reader's language: how a label meets its value (French: "TVA : …"). */
  language?: string;
  /** Arabic: the company's Arabic name and address when they are set. */
  arabic: boolean;
  ink: string;
  muted: string;
  line: string;
  /** The theme's error colour, for VOID. */
  danger: string;
}

const money = (minor: number, currency: string) => (isCurrency(currency) ? formatMoney(minor, currency) : `${currency} ${(minor / 100).toFixed(2)}`);

/**
 * A plan payment's invoice as a printable page (PDF on phones, the print dialog on the web), in the reader's language
 * (console Part 2.2): Saloqo's company and the salon as they were when it was issued, the plan and its period, the
 * amount, the tax (VAT inside the amount while registered; "Tax handled by Creem" for a card payment), and how it was
 * paid. A test invoice and a void one say so across the top.
 */
export function invoiceHtml(inv: Invoice, ctx: InvoicePrintContext): string {
  const { t } = ctx;
  const s = inv.seller;
  const b = inv.buyer;
  const vat = inv.tax_mode === 'vat';
  const lines = (xs: (string | null | false | undefined)[]) =>
    xs.filter((x): x is string => Boolean(x)).map((x) => `<div>${escape(x)}</div>`).join('');
  const name = (ctx.arabic && s.company_name_ar) || s.company_name || brand.appName;
  const address = (ctx.arabic && s.company_address_ar) || s.company_address;
  const seller = lines([
    s.company_type || s.company_authority ? [s.company_type, s.company_authority].filter(Boolean).join(' · ') : null,
    address,
    s.licence_number && t('invoice.licence', { number: s.licence_number }),
    vat && s.company_trn && t('invoice.trn', { trn: s.company_trn }),
    s.support_email || brand.supportEmail,
  ]);
  const buyer = lines([
    b.legal_name && b.legal_name !== b.salon ? b.salon : null,
    b.address,
    b.trn && labelled(b.tax_id_label || t('invoice.trnLabel'), b.trn, ctx.language),
  ]);
  const length = inv.months ? t('console.plans.months', { count: inv.months }) : '';
  const item = t('invoice.item', { app: brand.appName, length });
  const period =
    inv.period_from && inv.period_to ? t('invoice.period', { from: ctx.day(inv.period_from), to: ctx.day(inv.period_to) }) : '';
  const row = (label: string, value: string, strong = false) =>
    `<tr${strong ? ' class="strong"' : ''}><td>${escape(label)}</td><td class="num">${escape(value)}</td></tr>`;
  const totals = vat
    ? [
        row(t('invoice.net'), money(inv.net_minor, inv.currency)),
        row(t('invoice.vat', { rate: (inv.tax_rate_bps ?? 0) / 100 }), money(inv.tax_minor, inv.currency)),
        row(t('invoice.totalVat'), money(inv.amount_minor, inv.currency), true),
      ]
    : [row(t('invoice.total'), money(inv.amount_minor, inv.currency), true)];
  const refunds = inv.refunds ?? [];
  if (refunds.length > 0) {
    for (const r of refunds) totals.push(row(t('invoice.refund', { date: ctx.day(r.on) }), `− ${money(r.amount_minor, inv.currency)}`));
    const back = refunds.reduce((sum, r) => sum + r.amount_minor, 0);
    totals.push(row(t('invoice.afterRefunds'), money(inv.amount_minor - back, inv.currency), true));
  }
  const paid = t(`invoice.paid.${inv.method}`, { date: ctx.day(inv.issued_on) });
  const banners = [
    inv.void ? `<div class="banner void">${escape(t('invoice.void'))}</div>` : '',
    inv.series === 'TEST' ? `<div class="banner test">${escape(t('invoice.test'))}</div>` : '',
  ].join('');
  return `<!doctype html><html dir="${ctx.rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<style>
  body { font-family: -apple-system, Roboto, "Segoe UI", sans-serif; color: ${ctx.ink}; margin: 32px; font-size: 13px; }
  h1 { font-size: 22px; margin: 0; } .muted { color: ${ctx.muted}; }
  .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
  .facts { text-align: end; } .facts div { margin-bottom: 2px; }
  .parties { display: flex; gap: 32px; margin: 24px 0; } .parties > div { flex: 1; }
  .label { color: ${ctx.muted}; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
  .name { font-weight: 700; font-size: 14px; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { padding: 8px 4px; border-bottom: 1px solid ${ctx.line}; text-align: start; vertical-align: top; }
  th { color: ${ctx.muted}; font-weight: 400; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .num { text-align: end; direction: ltr; unicode-bidi: isolate; white-space: nowrap; }
  table.totals { width: 60%; margin-inline-start: auto; }
  tr.strong td { font-weight: 700; font-size: 15px; }
  .banner { border: 2px solid; padding: 6px 12px; font-weight: 700; text-align: center; margin-bottom: 16px; letter-spacing: 0.08em; }
  .void { color: ${ctx.danger}; } .test { color: ${ctx.muted}; }
  p.note { margin-top: 16px; }
</style></head><body>
${banners}
<div class="top">
  <div><h1>${escape(t(vat ? 'invoice.taxTitle' : 'invoice.title'))}</h1></div>
  <div class="facts">
    <div><span class="muted">${escape(t('invoice.number'))}</span> <span class="num">${escape(inv.number)}</span></div>
    <div><span class="muted">${escape(t('invoice.date'))}</span> ${escape(ctx.day(inv.issued_on))}</div>
  </div>
</div>
<div class="parties">
  <div><div class="label">${escape(t('invoice.from'))}</div><div class="name">${escape(name)}</div>${seller}</div>
  <div><div class="label">${escape(t('invoice.billTo'))}</div><div class="name">${escape(b.legal_name || b.salon)}</div>${buyer}</div>
</div>
<table>
  <tr><th>${escape(t('invoice.description'))}</th><th class="num">${escape(t('invoice.amount'))}</th></tr>
  <tr><td>${escape(item)}${period ? `<div class="muted">${escape(period)}</div>` : ''}</td><td class="num">${escape(money(vat ? inv.net_minor : inv.amount_minor, inv.currency))}</td></tr>
</table>
<table class="totals">${totals.join('')}</table>
<p class="note">${escape(paid)}${inv.tax_mode === 'creem' ? `<br><span class="muted">${escape(t('invoice.creem'))}</span>` : ''}${inv.tax_mode === 'none' ? `<br><span class="muted">${escape(t('invoice.noVat'))}</span>` : ''}</p>
</body></html>`;
}
