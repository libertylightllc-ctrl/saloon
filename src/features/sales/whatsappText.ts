/** The receipt as WhatsApp text, and phone numbers the way wa.me wants them (pure; tested). */
import { clockPattern } from '@/lib/clock';
import { formatAt } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';

import type { SaleDetail } from './api';
import { staffNames } from './staff';

/**
 * wa.me wants the country code, digits only. With the salon's country code (971 in the UAE):
 * "+971 50 111 0000" / "00971…" / "971501110000" stay; "050 111 0000" and "50 111 0000" get it ("971501110000").
 * A number without + or 00 counts as already international when it starts with the code and has 11+ digits (local
 * numbers are 10 digits at most). Without a known code, only international numbers are used.
 */
export function waNumber(phone: string | null | undefined, countryCode = '971'): string {
  const raw = (phone ?? '').trim();
  let d = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) {
    // already international
  } else if (d.startsWith('00')) d = d.slice(2);
  else if (!countryCode) return '';
  else if (d.startsWith('0')) d = countryCode + d.slice(1);
  else if (!(d.startsWith(countryCode) && d.length >= 11)) d = countryCode + d;
  return d.length >= 8 ? d : '';
}

export function receiptText(
  sale: SaleDetail,
  ctx: {
    businessName: string;
    branchName: string;
    timeZone: string;
    language: string;
    trn: string | null;
    legalName?: string | null;
    licence?: string | null;
    /** saloqo.com/r/<token>: the receipt as a PDF. */
    link?: string | null;
  },
  L: {
    title: string;
    sale: string;
    staff: string;
    vat: string;
    /** The second tax's line (Canada's PST…), or null. */
    vat2?: string | null;
    tip: string;
    total: string;
    paid: string;
    refunded: string;
    trn: string;
    thanks: string;
    pdf?: string;
    methods: Record<string, string>;
  },
): string {
  const say = (label: string, value: string) => labelled(label, value, ctx.language);
  const lines = [
    `*${ctx.businessName}* · ${ctx.branchName}`,
    ...(ctx.legalName ? [ctx.legalName] : []),
    ...(ctx.trn ? [`${L.trn} ${ctx.trn}`] : []),
    ...(ctx.licence ? [ctx.licence] : []),
    `${L.title} · ${L.sale} #${sale.number} · ${formatAt(sale.created_at, ctx.timeZone, clockPattern('d MMM yyyy HH:mm'), ctx.language)}`,
    ...(staffNames(sale) ? [say(L.staff, staffNames(sale))] : []),
    '',
    ...sale.sale_lines.map((l) => `${Number(l.qty)} × ${l.name_snapshot} — ${formatMoney(Math.round(l.unit_price_minor * Number(l.qty)))}`),
    ...(sale.vat_mode === 'on' ? [say(L.vat, formatMoney(sale.vat_minor - sale.tax2_minor))] : []),
    ...(sale.vat_mode === 'on' && L.vat2 ? [say(L.vat2, formatMoney(sale.tax2_minor))] : []),
    ...(sale.tip_minor ? [say(L.tip, formatMoney(sale.tip_minor))] : []),
    `*${say(L.total, formatMoney(sale.total_minor))}*`,
    ...sale.sale_payments.map((p) => say(`${L.paid} · ${L.methods[p.method] ?? p.method}`, formatMoney(p.amount_minor))),
    ...(sale.refunded_minor > 0 ? [say(L.refunded, formatMoney(-sale.refunded_minor))] : []),
    '',
    ...(ctx.link && L.pdf ? [`${L.pdf} ${ctx.link}`, ''] : []),
    L.thanks,
  ];
  return lines.join('\n');
}
