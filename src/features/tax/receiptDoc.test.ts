/**
 * Receipts drawn from their frozen copy (brief B5): Quebec in French and English, India's codes and state, Australia's
 * statement and GST-free mark, a payment record, a credit note, and amounts in each country's number style.
 */
import { createInstance } from 'i18next';

import en from '@/locales/en.json';
import fr from '@/locales/fr.json';

import { formatAmountIn, formatNumber, formatRate } from './numberFormat';
import { buildCreditNoteDoc, buildReceiptDoc, type DocSale, type DocWords } from './receiptDoc';
import { docHtml, docPage, docText } from './receiptDocRender';
import type { CreditNoteSnapshot, ReceiptSnapshot } from './snapshot';

async function words(first: 'en' | 'fr', second: 'en' | 'fr' | null): Promise<DocWords> {
  const i18n = createInstance();
  await i18n.init({ lng: first, fallbackLng: false, resources: { en: { translation: en }, fr: { translation: fr } }, interpolation: { escapeValue: false } });
  const t = (lng: string) => i18n.getFixedT(lng) as unknown as (k: string, v?: Record<string, unknown>) => string;
  return { t1: t(first), t2: second ? t(second) : null };
}

const seller = {
  business_name: 'Plateau Coupes',
  trade_name: 'Plateau Coupes',
  legal_name: null,
  branch_name: 'Plateau Coupes',
  address: '100 Rue Exemple, Montréal',
  phone: null,
  tax_ids: [
    { label: { en: 'GST/HST no.', fr: 'No de TPS/TVH' }, value: '123456789RT0001' },
    { label: { en: 'QST no.', fr: 'No de TVQ' }, value: '1234567890TQ0001' },
  ],
};

const quebec: ReceiptSnapshot = {
  v: 1, kind: 'receipt', mode: 'tax', inclusive: false, country: 'CA', region: 'QC', region_name: 'Quebec', gst_state_code: null,
  currency: 'CAD', decimals: 2, number_format: 'en', receipt_no: 'PC-000001', date: '2026-12-12', time_zone: 'America/Toronto',
  language: 'fr', language_2: 'en', title: { words: { fr: 'Reçu', en: 'Receipt' } }, seller,
  taxes: [
    { code: 'GST', label: { en: 'GST', fr: 'TPS' }, rate: 5, base_minor: 7000, amount_minor: 350, ledger: 'tax1', office: 'CRA' },
    { code: 'QST', label: { en: 'QST', fr: 'TVQ' }, rate: 9.975, base_minor: 7000, amount_minor: 698, ledger: 'tax2', office: 'QC' },
  ],
  statement: null, footer_statement: null, tax_free_mark: null, item_codes: false, notice: null,
  subtotal: 7000, discount: 0, taxable: 7000, tax: 1048, total_before_tip: 8048, tip: 0, total: 8048,
  cash_rounding: 2, gift_card: 0, deposit: 0, gift_card_code: null, gift_cards_sold: [],
};

const sale: DocSale = {
  created_at: '2026-12-12T15:00:00Z',
  customer_name: null,
  staff: null,
  sale_lines: [
    { qty: 1, name_snapshot: 'Coupe', unit_price_minor: 5000, tax_category: 'hair_service', tax_codes: [{ code: 'GST', rate: 5 }, { code: 'QST', rate: 9.975 }] },
    { qty: 1, name_snapshot: 'Shampooing', unit_price_minor: 2000, tax_category: 'product', tax_codes: [{ code: 'GST', rate: 5 }, { code: 'QST', rate: 9.975 }] },
  ],
  sale_payments: [{ method: 'cash', amount_minor: 8050 }],
  refunded_minor: 0,
};

describe('the bill of a visit from an earlier day', () => {
  it('shows the day of the visit under its own date, in both languages; otherwise nothing is added', async () => {
    const w = await words('fr', 'en');
    const when = '12 déc. 2026 10:00';
    const old = buildReceiptDoc({ ...quebec, visit_date: '2026-10-27' }, sale, w, when);
    expect(old.meta[2]).toMatch(/^Visite du 27 oct\.? 2026 \/ Visit on 27 Oct 2026$/);
    expect(docHtml(old, { ink: '#000', muted: '#666', line: '#ddd' })).toContain('Visit on 27 Oct 2026');
    expect(docText(old)).toContain('Visit on 27 Oct 2026');
    expect(buildReceiptDoc(quebec, sale, w, when).meta).toEqual(old.meta.filter((_, i) => i !== 2));
  });
});

describe('a pet salon', () => {
  const shared = { ...sale, customer_name: 'Rania Haddad', customer_number: 3, staff: 'Sami, Bina' };
  const pets = { ...shared, branches: { mode: 'pets' } };

  it('says Pet Parent, in both languages of the receipt; every other salon says Customer', async () => {
    const both = buildReceiptDoc(quebec, pets, await words('fr', 'en'), '').meta.join('\n').replace(/\u00a0/g, ' ');
    expect(both).toContain('Maître / Pet Parent : Rania Haddad · C-0003');
    expect(both).toContain('Sami, Bina');
    for (const branches of [{ mode: 'gents' }, { mode: 'ladies' }, null, undefined])
      expect(buildReceiptDoc(quebec, { ...shared, branches }, await words('en', null), '').meta.join('\n')).toMatch(/Customer\s?: Rania Haddad/);
  });

  it('on paper, in the PDF and in the WhatsApp text', async () => {
    const doc = buildReceiptDoc(quebec, pets, await words('en', null), '');
    const text = docText(doc, null, null, []);
    const paper = docHtml(doc, { paper: 'a4', ink: '#000', muted: '#000', line: '#000', qr: null, review: null, pages: [], logo: null });
    for (const out of [text, paper]) {
      expect(out).toMatch(/Pet Parent\s?: Rania Haddad/);
      expect(out).toMatch(/Served By\s?: Sami, Bina/);
      expect(out).not.toContain('Customer');
    }
  });
});

describe('number styles', () => {
  it.each([
    ['en', 123456789, '1,234,567.89'],
    ['eu', 123456789, '1.234.567,89'],
    ['space', 123456789, '1 234 567,89'],
    ['in', 123456789, '12,34,567.89'],
  ] as const)('%s', (style, minor, text) => {
    expect(formatNumber(minor, 2, style)).toBe(text);
  });
  it('three decimals, none, negatives and rates', () => {
    expect(formatNumber(7500, 3)).toBe('7.500');
    expect(formatNumber(1250, 0)).toBe('1,250');
    expect(formatAmountIn(-350, 'EUR', 2, 'eu')).toBe('-EUR 3,50');
    expect(formatRate(9.975)).toBe('9.975%');
    expect(formatRate(25.5, 'space')).toBe('25,5%');
  });
});

describe('a Quebec receipt', () => {
  it('is in French and English, with both taxes added and the cash rounding', async () => {
    const doc = buildReceiptDoc(quebec, sale, await words('fr', 'en'), '12 déc. 2026 10:00');
    expect(doc.title).toBe('Reçu / Receipt');
    expect(doc.seller.lines).toEqual(['100 Rue Exemple, Montréal', 'No de TPS/TVH / GST/HST no. 123456789RT0001', 'No de TVQ / QST no. 1234567890TQ0001']);
    expect(doc.meta[0]).toBe('N° / No. PC-000001');
    expect(doc.totals.map((r) => `${r.label}: ${r.value}`)).toEqual([
      'Sous-total / Subtotal: CAD 70.00',
      'TPS (5%) / GST (5%): CAD 3.50',
      'TVQ (9.975%) / QST (9.975%): CAD 6.98',
      'Total: CAD 80.48',
      'Arrondi en espèces / Cash Rounding: CAD 0.02',
      'Payé / Paid · Espèces / Cash: CAD 80.50',
    ]);
    // Both lines carry the same taxes, so no tag under each.
    expect(doc.items.map((i) => i.sub)).toEqual([null, null]);
    const html = docHtml(doc, { paper: '80mm', ink: '#000', muted: '#555', line: '#ddd' });
    expect(html).toContain('Reçu / Receipt');
    // French first: the colon keeps its non-breaking space (the owner, 15 Dec 2026).
    expect(docText(doc)).toContain('*Total\u00a0: CAD 80.48*');
  });
});

describe('other countries', () => {
  it('British Columbia tags lines whose taxes differ', async () => {
    const bc: ReceiptSnapshot = { ...quebec, region: 'BC', language: 'en', language_2: null, title: { words: { en: 'Receipt' } } };
    const lines = [
      { ...sale.sale_lines[0]!, tax_codes: [{ code: 'GST', rate: 5 }] },
      { ...sale.sale_lines[1]!, tax_codes: [{ code: 'GST', rate: 5 }, { code: 'PST', rate: 7 }] },
    ];
    const doc = buildReceiptDoc(bc, { ...sale, sale_lines: lines }, await words('en', null), '');
    expect(doc.items.map((i) => i.sub)).toEqual(['GST', 'GST + PST']);
  });

  it('India prints SAC and HSN codes, the state and the signatory line', async () => {
    const india: ReceiptSnapshot = {
      ...quebec, country: 'IN', region: 'KA', region_name: 'Karnataka', gst_state_code: '29', currency: 'INR', number_format: 'in',
      receipt_no: 'BLR/2627/00001', language: 'en', language_2: null, title: { words: { en: 'Tax Invoice' } }, item_codes: true,
      footer_statement: { en: 'Authorised signatory' }, subtotal: 12000000, total: 12600000, cash_rounding: 0,
    };
    const lines = [
      { ...sale.sale_lines[0]!, unit_price_minor: 12000000, item_code: '999721' },
      { ...sale.sale_lines[1]!, unit_price_minor: 0, item_code: '3305' },
    ];
    const doc = buildReceiptDoc(india, { ...sale, sale_lines: lines }, await words('en', null), '');
    expect(doc.items[0]!.amount).toBe('INR 1,20,000.00');
    expect(doc.items.map((i) => i.sub)).toEqual(['SAC 999721', 'HSN 3305']);
    expect(doc.seller.lines).toContain('State: Karnataka (29)');
    expect(doc.notes).toContain('Authorised signatory');
  });

  it('Australia: the statement under an included total, and GST-free beside an item without GST', async () => {
    const au: ReceiptSnapshot = {
      ...quebec, country: 'AU', region: null, inclusive: true, language: 'en', language_2: null, title: { words: { en: 'Tax Invoice' } },
      statement: { en: 'Total price includes GST' }, tax_free_mark: { en: 'GST-free' },
      taxes: [{ code: 'GST', label: { en: 'GST' }, rate: 10, base_minor: 5500, amount_minor: 500, ledger: 'tax1', office: null }],
    };
    const lines = [{ ...sale.sale_lines[0]!, tax_codes: [{ code: 'GST', rate: 10 }] }, { ...sale.sale_lines[1]!, tax_category: 'exempt', tax_codes: [] }];
    const doc = buildReceiptDoc(au, { ...sale, sale_lines: lines }, await words('en', null), '');
    expect(doc.notes).toContain('Total price includes GST');
    expect(doc.items[1]!.sub).toContain('GST-free');
    // Included tax is shown after the total.
    const labels = doc.totals.map((r) => r.label);
    expect(labels.indexOf('GST included (10%)')).toBeGreaterThan(labels.indexOf('Total'));
  });

  it('a country not supported yet: a payment record, no tax lines', async () => {
    const de: ReceiptSnapshot = { ...quebec, mode: 'payment_record', inclusive: true, notice: 'not_supported', taxes: [], language: 'en', language_2: null, title: { key: 'receipt.paymentRecord' } };
    const doc = buildReceiptDoc(de, sale, await words('en', null), '');
    expect(doc.title).toBe('Payment Record, Not A Tax Receipt');
    expect(doc.notice).toBe("Tax receipts aren't available for this country yet.");
    expect(doc.totals.some((r) => r.label.includes('GST'))).toBe(false);
  });
});

describe('a credit note', () => {
  it('names its receipt and gives back each tax', async () => {
    const credit: CreditNoteSnapshot = {
      v: 1, kind: 'credit_note', credit_note_no: 'CN-PC-000001', original_receipt_no: 'PC-000001', original_date: '2026-12-12',
      date: '2026-12-13', reason: 'Client unhappy', method: 'cash', amount: 8048, tip: 0, inclusive: false, country: 'CA',
      currency: 'CAD', decimals: 2, number_format: 'en', time_zone: 'America/Toronto', language: 'en', language_2: null,
      title: { key: 'receipt.creditNote' }, seller,
      taxes: quebec.taxes.map((t) => ({ ...t, base_minor: -t.base_minor, amount_minor: -t.amount_minor })),
    };
    const doc = buildCreditNoteDoc(credit, await words('en', null), '13 Dec 2026', '12 Dec 2026');
    expect(doc.title).toBe('Credit Note');
    expect(doc.meta).toEqual(['No. CN-PC-000001', '13 Dec 2026', 'For receipt PC-000001 of 12 Dec 2026', 'Reason: Client unhappy']);
    expect(doc.totals.map((r) => `${r.label}: ${r.value}`)).toEqual([
      'GST (5%): -CAD 3.50',
      'QST (9.975%): -CAD 6.98',
      'Refunded: -CAD 80.48',
      'Paid Back By: Cash',
    ]);
  });
});

describe('packages, points and gift cards on the receipt (prepaid clarity)', () => {
  const snap: ReceiptSnapshot = {
    ...quebec,
    language: 'en',
    language_2: null,
    gift_card: 3000,
    gift_card_left: 12100,
    gift_cards_sold: [{ code: 'AB12-CD34', amount_minor: 5000, expires_on: '2027-12-23' }],
    benefits: {
      points: { have: 778, earned: 79, used: 200, used_minor: 1000, reward_points: 100, reward_minor: 500, min: 0 },
    },
  };

  it('says what is left on the gift card, what points are worth, and when a sold card ends', async () => {
    const doc = buildReceiptDoc(snap, sale, await words('en', null), 'now');
    expect(doc.notes.map((n) => n.replace(/\u00a0/g, ' '))).toEqual([
      'Gift Card AB12-CD34: CAD 50.00, valid until 23 Dec 2027',
      'Left on this gift card: CAD 121.00',
      'Points: 79 earned, 200 used. Balance 778. Worth CAD 35.00 off.',
    ]);
  });

  it('a sale that earned and used no points says only what she has', async () => {
    const points = { have: 778, earned: 0, used: 0, used_minor: 0, reward_points: 100, reward_minor: 500, min: 0 };
    const doc = buildReceiptDoc({ ...snap, benefits: { points } }, sale, await words('en', null), 'now');
    expect(doc.notes.at(-1)?.replace(/\u00a0/g, ' ')).toBe('Points: 778. Worth CAD 35.00 off.');
  });

  it('an older sale without the amount left says nothing about it', async () => {
    const doc = buildReceiptDoc({ ...snap, gift_card_left: undefined }, sale, await words('en', null), 'now');
    expect(doc.notes.join()).not.toContain('Left on');
  });

  it('the card link: a line in the text, a QR code on paper; the page grows for it', async () => {
    const doc = buildReceiptDoc(snap, sale, await words('en', null), 'now');
    const url = 'https://www.saloqo.com/card/x';
    const text = docText(doc, { label: 'Receipt as PDF:', url: 'https://r' }, null, [{ label: 'See what you have left:', url }]);
    expect(text).toContain(`See what you have left: ${url}\nReceipt as PDF: https://r`);
    const look = { paper: '58mm' as const, ink: '#000', muted: '#000', line: '#000' };
    const pages = [{ url, svg: '<svg></svg>', modules: 33, lines: ['See what you have left:'] }];
    expect(docHtml(doc, { ...look, pages })).toContain(`data-page="${url}"`);
    expect(docPage(doc, { paper: '58mm', pages })!.height).toBeGreaterThan(docPage(doc, { paper: '58mm' })!.height + 70);
  });
});
