/**
 * A receipt, full tax invoice or credit note laid out from its frozen copy (snapshot.ts), in the salon's receipt
 * language and, where the law asks for two (Quebec: French and English), both: "Reçu / Receipt". Pure; drawn as HTML
 * and WhatsApp text by receiptDocRender.ts.
 */
import { formatBusinessDate, type BusinessDate } from '@/lib/dates';
import { labelled } from '@/lib/punctuation';

import { bilingual, wordIn } from './documents';
import {
  benefitNotes,
  customerWord,
  customerWithNo,
  discountLabel,
  discountParts,
  lineBenefit,
  lineName,
  lineTerms,
} from './receiptBenefits';
import { formatAmountIn, formatRate } from './numberFormat';
import type { CreditNoteSnapshot, ReceiptSnapshot, SnapshotSeller, SnapshotTax } from './snapshot';

export type Translate = (key: string, values?: Record<string, unknown>) => string;

/** The words in the receipt's language and its second one. */
export interface DocWords {
  t1: Translate;
  t2: Translate | null;
}

export interface DocRow {
  label: string;
  value: string;
  strong?: boolean;
}

export interface ReceiptDoc {
  rtl: boolean;
  /** The document's language: how a label meets its value (French: "Total : …"). */
  language: string;
  title: string;
  notice: string | null;
  seller: { name: string; lines: string[] };
  meta: string[];
  buyer: string[];
  items: { name: string; amount: string; sub: string | null }[];
  totals: DocRow[];
  notes: string[];
  thanks: string;
}

/** A sale's lines, payments and people, as loaded with it. */
export interface DocSale {
  created_at: string;
  customer_name: string | null;
  /** Release 3.1 (H 27): the customer's number, printed beside their name ("C-0042"). */
  customer_number?: number | null;
  /** The branch that sold it, for the customer's word. */
  branches?: { mode: string } | null;
  staff: string | null;
  sale_lines: {
    qty: number | string;
    name_snapshot: string;
    unit_price_minor: number;
    tax_category?: string | null;
    tax_codes?: { code: string; rate: number }[] | null;
    item_code?: string | null;
    /** Release 3: package_use, membership_use…, and a reward, points or a membership's % off on the line. */
    kind?: string | null;
    benefit?: string | null;
    /** Release 3.1: every discount on the line (its own and its share of the typed one), to name the discount. */
    discount_minor?: number | null;
    customer_membership_id?: string | null;
    /** A membership line's terms (the shared receipt sends them; else the frozen copy's memberships). */
    membership_terms?: string | null;
    customer_package_id?: string | null;
    package_terms?: string | null;
  }[];
  sale_payments: { method: string; amount_minor: number }[];
  refunded_minor: number;
}

const RTL = new Set(['ar', 'ur']);

function both(
  w: DocWords,
  key: string,
  values?: (second: boolean) => Record<string, unknown>,
): string {
  const first = w.t1(key, values?.(false));
  const other = w.t2 ? w.t2(key, values?.(true)) : null;
  return other && other !== first ? `${first} / ${other}` : first;
}

function sellerLines(
  s: SnapshotSeller,
  lang: string,
  lang2: string | null,
  extra: string[],
): { name: string; lines: string[] } {
  const name = s.trade_name || s.business_name;
  const legal = s.legal_name && s.legal_name.trim() !== name.trim() ? [s.legal_name] : [];
  const place = [s.branch_name !== name ? s.branch_name : null, s.address, s.phone]
    .filter(Boolean)
    .join(' · ');
  const ids = s.tax_ids.map((id) => `${bilingual(id.label, lang, lang2) ?? ''} ${id.value}`.trim());
  const licence = s.licence_number ? [`${s.licence_label ?? ''} ${s.licence_number}`.trim()] : [];
  return { name, lines: [...legal, ...(place ? [place] : []), ...ids, ...licence, ...extra] };
}

/** "GST (5%)" added or "VAT included (5%)", in both languages. */
function taxRow(
  w: DocWords,
  snap: {
    inclusive: boolean;
    language: string;
    language_2: string | null;
    number_format: ReceiptSnapshot['number_format'];
  },
  t: SnapshotTax,
  money: (n: number) => string,
): DocRow {
  const key = snap.inclusive ? 'receipt.vatIncluded' : 'receipt.vatAdded';
  const label = both(w, key, (second) => ({
    tax: wordIn(t.label, second ? (snap.language_2 ?? snap.language) : snap.language) ?? t.code,
    rate: formatRate(t.rate, snap.number_format),
  }));
  return { label, value: money(t.amount_minor) };
}

export function buildReceiptDoc(
  snap: ReceiptSnapshot,
  sale: DocSale,
  w: DocWords,
  when: string,
): ReceiptDoc {
  const money = (n: number) => formatAmountIn(n, snap.currency, snap.decimals, snap.number_format);
  const words = (x: Parameters<typeof bilingual>[0]) =>
    bilingual(x, snap.language, snap.language_2);
  const taxed = snap.mode === 'tax';
  const title = 'key' in snap.title ? both(w, snap.title.key) : (words(snap.title.words) ?? '');
  const state =
    snap.gst_state_code && snap.region_name
      ? [
          labelled(
            both(w, 'receipt.state'),
            `${snap.region_name} (${snap.gst_state_code})`,
            snap.language,
          ),
        ]
      : [];

  // The taxes on each line, shown when lines differ ("GST" on a haircut, "GST + PST" on a product in BC), by the
  // tax's printed name; with its rate when the same tax has two rates on the bill ("BTW 9%", "BTW 21%").
  const labelOf = (code: string) => {
    const x = snap.taxes.find((t) => t.code === code);
    return x ? (wordIn(x.label, snap.language) ?? code) : code;
  };
  const rates = (code: string) =>
    new Set(
      sale.sale_lines.flatMap((l) =>
        (l.tax_codes ?? []).filter((c) => c.code === code).map((c) => c.rate),
      ),
    );
  const tagOf = (l: DocSale['sale_lines'][number]) =>
    (l.tax_codes ?? [])
      .map((c) =>
        rates(c.code).size > 1
          ? `${labelOf(c.code)} ${formatRate(c.rate, snap.number_format)}`
          : labelOf(c.code),
      )
      .join(' + ');
  const sets = new Set(sale.sale_lines.map(tagOf));
  const tagLines = taxed && sets.size > 1;
  const freeMark = taxed ? words(snap.tax_free_mark) : null;
  const say = (key: string, values?: (second: boolean) => Record<string, unknown>) =>
    both(w, key, values);
  const termsOf = (l: DocSale['sale_lines'][number]) => {
    const terms = lineTerms(l, snap.benefits);
    return terms ? labelled(both(w, 'card.terms'), terms, snap.language) : null;
  };
  // The discount named by what it was: points, a membership's % off, the stamp card's reward, the typed discount.
  const discounts = discountParts({
    total: snap.discount,
    subtotal: snap.subtotal,
    lines: sale.sale_lines,
    benefits: snap.benefits,
  });
  const items = sale.sale_lines.map((l) => {
    const codes = tagOf(l);
    const sub = [
      snap.item_codes && l.item_code
        ? `${l.tax_category === 'product' ? 'HSN' : 'SAC'} ${l.item_code}`
        : null,
      tagLines && codes ? codes : null,
      freeMark && !codes && l.tax_category !== 'voucher' && !l.kind?.endsWith('_use')
        ? freeMark
        : null,
      lineBenefit(l, say),
      termsOf(l),
    ].filter(Boolean);
    return {
      name: `${Number(l.qty)} × ${lineName(l, say)}`,
      amount: money(Math.round(l.unit_price_minor * Number(l.qty))),
      sub: sub.length ? sub.join(' · ') : null,
    };
  });

  const taxRows = taxed ? snap.taxes.map((t) => taxRow(w, snap, t, money)) : [];
  const totals: DocRow[] = [
    { label: both(w, 'sale.subtotal'), value: money(snap.subtotal) },
    ...discounts.map((d) => ({ label: discountLabel(d, say), value: money(-d.amount) })),
    ...(snap.inclusive ? [] : taxRows),
    ...(snap.tip ? [{ label: both(w, 'sale.tip'), value: money(snap.tip) }] : []),
    { label: both(w, 'receipt.total'), value: money(snap.total), strong: true },
    ...(snap.inclusive ? taxRows : []),
    ...(snap.deposit ? [{ label: both(w, 'receipt.deposit'), value: money(-snap.deposit) }] : []),
    ...(snap.gift_card
      ? [
          {
            label: `${both(w, 'receipt.giftCardUsed')} ${snap.gift_card_code ?? ''}`.trim(),
            value: money(-snap.gift_card),
          },
        ]
      : []),
    ...(snap.cash_rounding
      ? [{ label: both(w, 'receipt.cashRounding'), value: money(snap.cash_rounding) }]
      : []),
    ...sale.sale_payments.map((p) => ({
      label: `${both(w, 'receipt.paid')} · ${both(w, `sale.methods.${p.method}`)}`,
      value: money(p.amount_minor),
    })),
    ...(sale.refunded_minor > 0
      ? [{ label: both(w, 'receipt.refunded'), value: money(-sale.refunded_minor) }]
      : []),
  ];

  const b = snap.buyer;
  const buyer = b
    ? [
        labelled(both(w, 'receipt.billTo'), b.name, snap.language),
        ...(b.address ? [b.address] : []),
        ...(b.tax_id ? [labelled(both(w, 'receipt.customerTaxId'), b.tax_id, snap.language)] : []),
        ...(b.state ? [labelled(both(w, 'receipt.placeOfSupply'), b.state, snap.language)] : []),
        ...(b.contact ? [b.contact] : []),
        ...(b.payment_terms
          ? [labelled(both(w, 'receipt.paymentTerms'), b.payment_terms, snap.language)]
          : []),
      ]
    : [];

  return {
    rtl: RTL.has(snap.language),
    language: snap.language,
    title:
      snap.version && snap.version > 1
        ? `${title} · ${both(w, 'receipt.version', () => ({ n: snap.version }))}`
        : title,
    notice: snap.notice === 'not_supported' ? both(w, 'receipt.notSupportedNote') : null,
    seller: sellerLines(snap.seller, snap.language, snap.language_2, state),
    meta: [
      `${both(w, 'receipt.number')} ${snap.receipt_no}`,
      when,
      ...(snap.visit_date
        ? [
            both(w, 'receipt.visitOn', (second) => ({
              date: formatBusinessDate(snap.visit_date as BusinessDate, 'dd MMM yyyy', second ? (snap.language_2 ?? snap.language) : snap.language),
            })),
          ]
        : []),
      ...(sale.customer_name && !b
        ? [
            labelled(
              both(w, customerWord(sale)),
              customerWithNo(sale.customer_name, sale.customer_number),
              snap.language,
            ),
          ]
        : []),
      ...(sale.staff ? [labelled(both(w, 'receipt.staff'), sale.staff, snap.language)] : []),
    ],
    buyer,
    items,
    totals,
    notes: [
      ...(taxed && snap.inclusive && snap.statement ? [words(snap.statement) ?? ''] : []),
      ...snap.gift_cards_sold.map((g) =>
        g.expires_on
          ? both(w, 'receipt.giftCardUntil', (second) => ({
              code: g.code,
              amount: money(g.amount_minor),
              date: formatBusinessDate(
                g.expires_on as BusinessDate,
                'dd MMM yyyy',
                second ? (snap.language_2 ?? snap.language) : snap.language,
              ),
            }))
          : both(w, 'receipt.giftCardCode', () => ({ code: g.code, amount: money(g.amount_minor) })),
      ),
      ...(snap.gift_card && snap.gift_card_left !== null && snap.gift_card_left !== undefined
        ? [both(w, 'prepaid.receipt.giftCardLeft', () => ({ amount: money(snap.gift_card_left!) }))]
        : []),
      ...benefitNotes(snap.benefits, say, snap.language, snap.language_2, money),
      ...(taxed && snap.footer_statement ? [words(snap.footer_statement) ?? ''] : []),
    ].filter(Boolean),
    thanks: both(w, 'receipt.thanks'),
  };
}

/** A credit note: its number, the receipt it corrects, the reason, each tax given back and the amount refunded. */
export function buildCreditNoteDoc(
  snap: CreditNoteSnapshot,
  w: DocWords,
  when: string,
  originalWhen: string,
): ReceiptDoc {
  const money = (n: number) => formatAmountIn(n, snap.currency, snap.decimals, snap.number_format);
  return {
    rtl: RTL.has(snap.language),
    language: snap.language,
    title: both(w, 'receipt.creditNote'),
    notice: null,
    seller: sellerLines(snap.seller, snap.language, snap.language_2, []),
    meta: [
      `${both(w, 'receipt.number')} ${snap.credit_note_no}`,
      when,
      both(w, 'receipt.forReceipt', () => ({ no: snap.original_receipt_no, date: originalWhen })),
      labelled(both(w, 'receipt.reason'), snap.reason, snap.language),
    ],
    buyer: [],
    items: [],
    totals: [
      ...snap.taxes.map((t) => taxRow(w, snap, t, money)),
      ...(snap.tip ? [{ label: both(w, 'sale.tip'), value: money(-snap.tip) }] : []),
      { label: both(w, 'receipt.refundTotal'), value: money(-snap.amount), strong: true },
      { label: both(w, 'receipt.refundedBy'), value: both(w, `sale.methods.${snap.method}`) },
    ],
    notes: [],
    thanks: both(w, 'receipt.thanks'),
  };
}
