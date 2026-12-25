/** The receipt as WhatsApp text, and phone numbers the way wa.me wants them (pure; tested). */
import { clockPattern } from '@/lib/clock';
import { formatAt } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import {
  type NamedLine,
  customerNumberOf,
  customerWithNo,
  discountParts,
  type DiscountPart,
} from '@/features/tax/receiptBenefits';
import { saleNo } from './saleNumber';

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

/**
 * The older receipt (sales from before tax by country) as WhatsApp text. Release 3.1: the customer with their number,
 * how each line was paid, and the discount by what it was, when the labels for them are given.
 */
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
    customer?: string;
    discount?: string;
    benefitOf?: (l: { kind?: string | null; benefit?: string | null }) => string | null;
    /** A line's name in the receipt's language (a travel fee). */
    nameOf?: (l: NamedLine) => string;
    discountOf?: (p: DiscountPart) => string;
  },
): string {
  const say = (label: string, value: string) => labelled(label, value, ctx.language);
  const lines = [
    `*${ctx.businessName}* · ${ctx.branchName}`,
    ...(ctx.legalName ? [ctx.legalName] : []),
    ...(ctx.trn ? [`${L.trn} ${ctx.trn}`] : []),
    ...(ctx.licence ? [ctx.licence] : []),
    `${L.title} · ${L.sale} ${saleNo(sale)} · ${formatAt(sale.created_at, ctx.timeZone, clockPattern('d MMM yyyy HH:mm'), ctx.language)}`,
    ...(sale.customer_name && L.customer
      ? [say(L.customer, customerWithNo(sale.customer_name, customerNumberOf(sale)))]
      : []),
    ...(staffNames(sale) ? [say(L.staff, staffNames(sale))] : []),
    '',
    ...sale.sale_lines.map((l) => {
      const note = L.benefitOf?.(l);
      return `${Number(l.qty)} × ${L.nameOf?.(l) ?? l.name_snapshot}${note ? ` (${note})` : ''} — ${formatMoney(Math.round(l.unit_price_minor * Number(l.qty)))}`;
    }),
    ...(L.discountOf || L.discount
      ? discountParts({
          total: sale.discount_minor ?? 0,
          subtotal: sale.subtotal_minor ?? 0,
          lines: sale.sale_lines,
        }).map((d) => say(L.discountOf ? L.discountOf(d) : L.discount!, formatMoney(-d.amount)))
      : []),
    ...(sale.vat_mode === 'on' ? [say(L.vat, formatMoney(sale.vat_minor - sale.tax2_minor))] : []),
    ...(sale.vat_mode === 'on' && L.vat2 ? [say(L.vat2, formatMoney(sale.tax2_minor))] : []),
    ...(sale.tip_minor ? [say(L.tip, formatMoney(sale.tip_minor))] : []),
    `*${say(L.total, formatMoney(sale.total_minor))}*`,
    ...sale.sale_payments.map((p) =>
      say(`${L.paid} · ${L.methods[p.method] ?? p.method}`, formatMoney(p.amount_minor)),
    ),
    ...(sale.refunded_minor > 0 ? [say(L.refunded, formatMoney(-sale.refunded_minor))] : []),
    '',
    ...(ctx.link && L.pdf ? [`${L.pdf} ${ctx.link}`, ''] : []),
    L.thanks,
  ];
  return lines.join('\n');
}
