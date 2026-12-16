/**
 * Asking for a Google review on receipts (Release 2 Part B): only Google's links are kept, the QR code is big enough to
 * scan on a 58 mm roll, the review block sits after the thanks line apart from a tax QR code, and the WhatsApp message
 * ends with the review sentence in place of the thanks line. The words keep Google's rules in every language.
 */
import { createInstance } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';
import { qrOf } from '@/features/tax/printDoc';
import { buildReceiptDoc, type DocSale, type DocWords } from '@/features/tax/receiptDoc';
import { docHtml, docPage, docText } from '@/features/tax/receiptDocRender';
import type { ReceiptSnapshot } from '@/features/tax/snapshot';

import { reviewQrMm } from './receiptPaper';
import { reviewQr, reviewSentence, tidyReviewLink } from './reviewAsk';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/i18n', () => ({ i18n: {}, isLanguage: () => true, loadLanguage: async () => undefined }));

describe('the Google review link', () => {
  it.each([
    ['https://g.page/r/CabcDEF123/review', 'https://g.page/r/CabcDEF123/review'],
    ['g.page/r/CabcDEF123/review', 'https://g.page/r/CabcDEF123/review'],
    ['  http://maps.app.goo.gl/AbCd1234  ', 'https://maps.app.goo.gl/AbCd1234'],
    ['https://search.google.com/local/writereview?placeid=ChIJabc123', 'https://search.google.com/local/writereview?placeid=ChIJabc123'],
    ['https://www.google.com/maps/place/Al+Barsha+Gents/', 'https://www.google.com/maps/place/Al+Barsha+Gents/'],
    ['HTTPS://google.com/maps?cid=123', 'https://google.com/maps?cid=123'],
  ])('keeps %s', (input, kept) => {
    expect(tidyReviewLink(input)).toBe(kept);
  });

  it.each([
    '',
    '   ',
    'https://example.com/review',
    'https://g.page.example.com/r/x',
    'https://google.com/search?q=salon',
    'https://www.google.com/maps',
    'https://search.google.com/local/writereview',
    'https://maps.app.goo.gl/',
    'javascript:alert(1)',
    'https://g.page/r/abc def',
    'https://g.page/r/"><script>',
    `https://g.page/r/${'x'.repeat(300)}`,
  ])('refuses %j', (input) => {
    expect(tidyReviewLink(input)).toBeNull();
  });
});

describe('the QR code size', () => {
  it('is at least 0.6 mm a module, 26 mm or more, never wider than the paper', () => {
    const short = reviewQr('https://g.page/r/CabcDEF123/review');
    const long = reviewQr(`https://www.google.com/maps/place/${'Salon+'.repeat(40)}`);
    expect(reviewQrMm('58mm', short.modules)).toBe(26);
    expect(reviewQrMm('58mm', long.modules)).toBeGreaterThanOrEqual(Math.min(48, long.modules * 0.6));
    expect(reviewQrMm('58mm', long.modules)).toBeLessThanOrEqual(48);
    expect(reviewQrMm('80mm', 200)).toBe(72);
    expect(reviewQrMm('a4', 200)).toBe(60);
    expect(reviewQr('https://g.page/r/x/review').svg).toContain('<svg');
  });
});

const resources = { en, ar, hi, ur, es, fr, pt };

async function words(first: keyof typeof resources, second: keyof typeof resources | null): Promise<DocWords> {
  const i18n = createInstance();
  await i18n.init({
    lng: first,
    fallbackLng: false,
    resources: Object.fromEntries(Object.entries(resources).map(([k, v]) => [k, { translation: v }])),
    interpolation: { escapeValue: false },
  });
  const t = (lng: string) => i18n.getFixedT(lng) as unknown as (k: string, v?: Record<string, unknown>) => string;
  return { t1: t(first), t2: second ? t(second) : null };
}

const uae: ReceiptSnapshot = {
  v: 1, kind: 'receipt', mode: 'none', inclusive: true, country: 'AE', region: null, region_name: null, gst_state_code: null,
  currency: 'AED', decimals: 2, number_format: 'en', receipt_no: 'AB-000001', date: '2026-12-16', time_zone: 'Asia/Dubai',
  language: 'en', language_2: 'ar', title: { key: 'receipt.receipt' },
  seller: { business_name: 'Demo Gents', trade_name: 'Demo Gents', legal_name: null, branch_name: 'Demo Gents', address: 'Dubai', phone: null, tax_ids: [] },
  taxes: [], statement: null, footer_statement: null, tax_free_mark: null, item_codes: false, notice: null,
  subtotal: 5000, discount: 0, taxable: 0, tax: 0, total_before_tip: 5000, tip: 0, total: 5000,
  cash_rounding: 0, gift_card: 0, deposit: 0, gift_card_code: null, gift_cards_sold: [],
} as unknown as ReceiptSnapshot;

const sale: DocSale = {
  created_at: '2026-12-16T10:00:00Z',
  customer_name: null,
  staff: null,
  sale_lines: [{ qty: 1, name_snapshot: 'Haircut', unit_price_minor: 5000, tax_category: 'hair_service', tax_codes: [] }],
  sale_payments: [{ method: 'cash', amount_minor: 5000 }],
  refunded_minor: 0,
};

const URL = 'https://g.page/r/CabcDEF123/review';

describe('the review block on a receipt', () => {
  it('comes after the thanks line and apart from a tax QR code, with its words in both receipt languages', async () => {
    const w = await words('en', 'ar');
    const doc = buildReceiptDoc(uae, sale, w, '16 Dec 2026 14:00');
    const block = { url: URL, ...reviewQr(URL), lines: [w.t1('receipt.reviewQr'), w.t2!('receipt.reviewQr')] };
    const html = docHtml(doc, { paper: '58mm', ink: '#000', muted: '#000', line: '#000', qr: qrOf('TAX-QR-TEXT'), review: block });
    const tax = html.indexOf('data-qr="TAX-QR-TEXT"');
    const thanks = html.indexOf('class="muted thanks"');
    const review = html.indexOf(`data-review="${URL}"`);
    expect(tax).toBeGreaterThan(0);
    expect(thanks).toBeGreaterThan(tax);
    expect(review).toBeGreaterThan(thanks);
    // Each language's line reads in its own direction (the Arabic one ends with "Google" on its left).
    expect(html).toContain('<div dir="auto">Tell others about your visit on Google</div><div dir="auto">أخبروا الآخرين عن زيارتكم على Google</div>');
    expect(html).toContain('.review { margin-top: 14px; padding-top: 12px; border-top: 1px dashed');
    expect(html).toMatch(/class="review-qr" style="width: 26mm"/);
    // The phone PDF's roll grows by the review block.
    const without = docPage(doc, { paper: '58mm', qr: qrOf('TAX-QR-TEXT') })!;
    const withIt = docPage(doc, { paper: '58mm', qr: qrOf('TAX-QR-TEXT'), review: block })!;
    expect(withIt.height - without.height).toBeGreaterThan(80);
  });

  it('is left out when the sale does not carry it', async () => {
    const doc = buildReceiptDoc(uae, sale, await words('en', null), '16 Dec 2026 14:00');
    const html = docHtml(doc, { paper: '80mm', ink: '#000', muted: '#000', line: '#000' });
    expect(html).not.toContain('data-review');
    expect(docText(doc).split('\n').pop()).toBe('Thank you for visiting.');
  });

  it('ends the WhatsApp message in place of the thanks line', async () => {
    const w = await words('en', 'ar');
    const doc = buildReceiptDoc(uae, sale, w, '16 Dec 2026 14:00');
    const text = docText(doc, { label: w.t1('receipt.pdfLine'), url: 'https://saloqo.com/r/abc' }, w.t1('receipt.reviewAsk', { link: URL }));
    const lines = text.split('\n');
    expect(lines.pop()).toBe(`Thank you for visiting! If you have a minute, tell others about your visit on Google: ${URL}`);
    expect(text).not.toContain('Thank you for visiting.');
    expect(text.match(/Thank you/g)).toHaveLength(1);
  });
});

describe('the WhatsApp sentence', () => {
  it('ends with the bare link in right-to-left languages too (no direction marks a phone could take into the link)', async () => {
    const w = await words('ar', null);
    // As the app's own i18n does for Arabic and Urdu (src/lib/i18n isolateForRtl).
    const rtl = (k: string, v?: Record<string, unknown>) => w.t1(k, v && { ...v, link: `\u2068${String(v.link)}\u2069` });
    const sentence = reviewSentence(rtl, URL);
    expect(sentence.endsWith(`: ${URL}`)).toBe(true);
    expect(sentence).not.toMatch(/[\u2068\u2069]/);
    // The owner's wording (16 Dec): all plural, matching the thanks ("\u0634\u0643\u0631\u064b\u0627 \u0644\u0632\u064a\u0627\u0631\u062a\u0643\u0645").
    expect(sentence).toBe(`\u0634\u0643\u0631\u064b\u0627 \u0644\u0632\u064a\u0627\u0631\u062a\u0643\u0645! \u0625\u0646 \u0643\u0627\u0646 \u0644\u062f\u064a\u0643\u0645 \u062f\u0642\u064a\u0642\u0629\u060c \u0623\u062e\u0628\u0631\u0648\u0627 \u0627\u0644\u0622\u062e\u0631\u064a\u0646 \u0639\u0646 \u0632\u064a\u0627\u0631\u062a\u0643\u0645 \u0639\u0644\u0649 Google: ${URL}`);
    expect(reviewSentence((await words('en', null)).t1, URL)).toBe(
      `Thank you for visiting! If you have a minute, tell others about your visit on Google: ${URL}`,
    );
  });
});

describe("Google's rules in every language", () => {
  it.each(Object.keys(resources))('%s: one link, no rating words, stars, gifts or discounts', (lang) => {
    const r = (resources as Record<string, { receipt: Record<string, string> }>)[lang]!.receipt;
    const ask = r.reviewAsk!;
    const line = r.reviewQr!;
    expect(ask.match(/\{\{link\}\}/g)).toHaveLength(1);
    expect(ask.trim().endsWith('{{link}}')).toBe(true);
    for (const text of [ask, line]) {
      expect(text).not.toMatch(/[★⭐]|\b5\b|٥|५/);
      expect(text).toContain('Google');
    }
    if (lang === 'en') {
      for (const text of [ask, line]) expect(text).not.toMatch(/star|rate|rating|gift|discount|free|offer|now\b|please/i);
    }
  });
});
