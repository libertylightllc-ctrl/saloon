/**
 * A plan payment's invoice as a page (console Part 2.2): VAT taken out of the amount while registered, Creem's note
 * for a card payment, VOID and TEST across the top, and Arabic read right to left with the company's Arabic name.
 * Made-up company and salon.
 */
import { formatBusinessDate } from '@/lib/dates';
import { i18n, initI18n } from '@/lib/i18n';
import arabic from '@/locales/ar.json';

import type { Invoice } from './invoiceApi';
import { invoiceHtml } from './invoicePrint';

const invoice: Invoice = {
  id: 'i-1',
  event_id: 'e-1',
  business_id: 'b-1',
  number: 'SLQ-2026-0007',
  series: 'SLQ',
  issued_on: '2026-11-29',
  months: 6,
  period_from: '2026-12-30',
  period_to: '2027-06-29',
  amount_minor: 27000,
  currency: 'AED',
  method: 'bank',
  tax_mode: 'vat',
  tax_rate_bps: 500,
  net_minor: 25714,
  tax_minor: 1286,
  seller: {
    company_name: 'Cedar Labs FZ-LLC',
    company_name_ar: 'سيدار لابس',
    company_type: 'FZ-LLC',
    company_authority: 'Example Free Zone',
    licence_number: 'L-0000',
    company_address: 'Office 12, Dubai',
    company_address_ar: 'مكتب 12، دبي',
    company_trn: '100200300400500',
    support_email: 'help@cedar.test',
  },
  buyer: {
    salon: 'Palm Salon',
    code: 'palm22',
    country_code: 'AE',
    legal_name: 'Palm Salon LLC',
    address: 'Shop 4, Al Wasl Road, Dubai',
    trn: '100300500700900',
    tax_id_label: 'TRN',
  },
  paid_at: '2026-11-29T08:00:00Z',
  void: false,
};

const page = (inv: Invoice, lng = 'en') =>
  invoiceHtml(inv, {
    t: i18n.getFixedT(lng) as (key: string, values?: Record<string, unknown>) => string,
    day: (d) => formatBusinessDate(d, 'd MMM yyyy', lng),
    rtl: lng === 'ar',
    arabic: lng === 'ar',
    ink: '#111',
    muted: '#666',
    line: '#ddd',
    danger: '#c00',
  });
const text = (html: string) => html.replace(/<style>[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ /g, ' ');

beforeAll(async () => {
  await initI18n('en');
  if (!i18n.hasResourceBundle('ar', 'translation')) i18n.addResourceBundle('ar', 'translation', arabic);
});

it('a bank transfer while registered: a tax invoice with VAT taken out of the amount', () => {
  const t = text(page(invoice));
  expect(t).toContain('Tax invoice');
  expect(t).toContain('Invoice number SLQ-2026-0007');
  expect(t).toContain('Cedar Labs FZ-LLC');
  expect(t).toContain('TRN 100200300400500');
  expect(t).toContain('Palm Salon LLC');
  expect(t).toContain('TRN: 100300500700900');
  expect(t).toContain('Saloqo plan · 6 months');
  expect(t).toContain('30 Dec 2026 – 29 Jun 2027');
  expect(t).toContain('Amount before VAT AED 257.14');
  expect(t).toContain('VAT 5% AED 12.86');
  expect(t).toContain('Total paid (VAT included) AED 270.00');
  expect(t).toContain('Paid by bank transfer on 29 Nov 2026');
  expect(t).not.toContain('VOID');
});

it('a card payment: Creem handles the tax, and Saloqo shows no VAT or TRN', () => {
  const t = text(page({ ...invoice, method: 'card', tax_mode: 'creem', tax_rate_bps: null, currency: 'USD', amount_minor: 1997, net_minor: 1997, tax_minor: 0 }));
  expect(t).toMatch(/^ ?Invoice /);
  expect(t).toContain('Total paid USD 19.97');
  expect(t).toContain('Paid by card on 29 Nov 2026');
  expect(t).toContain('Tax handled by Creem (merchant of record).');
  expect(t).not.toContain('100200300400500');
  expect(t).not.toContain('VAT 5%');
});

it('not registered: no VAT; a void and a test invoice say so across the top', () => {
  const none = { ...invoice, tax_mode: 'none' as const, tax_rate_bps: null, net_minor: 27000, tax_minor: 0 };
  expect(text(page(none))).toContain('No VAT charged.');
  expect(text(page({ ...none, void: true }))).toMatch(/^ ?VOID /);
  expect(text(page({ ...none, series: 'TEST', number: 'TEST-2026-0001' }))).toMatch(/^ ?TEST: not a real invoice /);
});

it('Arabic: right to left, with the company’s Arabic name and address', () => {
  const html = page(invoice, 'ar');
  expect(html).toContain('dir="rtl"');
  const t = text(html).replace(/[⁦-⁩]/g, '');
  expect(t).toContain('فاتورة ضريبية');
  expect(t).toContain('سيدار لابس');
  expect(t).toContain('مكتب 12، دبي');
  expect(t).toContain('SLQ-2026-0007');
});

it('refunds (Part 2.4) are listed under the total, with what was paid after them', () => {
  const t = text(page({ ...invoice, refunded_minor: 7000, refunds: [{ amount_minor: 7000, on: '2026-12-02', reason: 'Closed for a week' }] }));
  expect(t).toContain('Total paid (VAT included) AED 270.00');
  expect(t).toContain('Refunded on 2 Dec 2026 − AED 70.00');
  expect(t).toContain('Paid after refunds AED 200.00');
  expect(text(page(invoice))).not.toContain('Refunded');
});

it('the salon’s own words are printed as text, never as markup', () => {
  const html = page({ ...invoice, buyer: { ...invoice.buyer, legal_name: '<b>Palm</b> & Co' } });
  expect(html).toContain('&lt;b&gt;Palm&lt;/b&gt; &amp; Co');
});
