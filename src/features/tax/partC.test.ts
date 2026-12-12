/**
 * Part C of the global tax brief: the 37 cases, on the shared calculation with the rates exactly as seeded
 * (data/seed.json, which the database migration is written from). The service line is hair_service and the product
 * line product unless a case says otherwise; every sale is dated 2026-12-12 unless stated.
 */
import { documentTitle } from './documents';
import { cashRounding, computeTax, creditNoteTaxes, type TaxLineInput, type TaxResult } from './engine';
import seed from './data/seed.json';
import { formatReceiptNo, ReceiptNumberTooLong, receiptPeriod } from './receiptNumber';
import type { SalesTaxRate, TaxProfile, TaxRegion } from './types';

const profiles = seed.profiles as unknown as TaxProfile[];
const regions = seed.regions as unknown as TaxRegion[];
const rates = seed.rates as unknown as SalesTaxRate[];

const svc = (gross: number, discount = 0): TaxLineInput => ({ gross, discount, category: 'hair_service' });
const prod = (gross: number, gstRate?: number): TaxLineInput => ({ gross, category: 'product', gstRate: gstRate ?? null });

function sale(
  country: string,
  lines: TaxLineInput[],
  o: { region?: string; date?: string; registered?: boolean; us?: [number, boolean]; tip?: number; saleDiscount?: number; rates?: SalesTaxRate[] } = {},
): TaxResult {
  const profile = profiles.find((p) => p.country_code === country) ?? null;
  const region = regions.find((r) => r.country_code === country && r.region_code === o.region) ?? null;
  return computeTax({
    profile,
    region,
    rates: o.rates ?? rates,
    branch: {
      registered: o.registered ?? true,
      regionCode: o.region ?? null,
      pricesIncludeTax: profile?.prices_include_tax_default ?? true,
      usCombinedRate: o.us?.[0] ?? null,
      usServicesTaxed: o.us?.[1] ?? false,
    },
    date: o.date ?? '2026-12-12',
    lines,
    tip: o.tip,
    saleDiscount: o.saleDiscount,
  });
}

/** "VAT 5% 4.00" lines, for comparing at a glance. */
const taxes = (r: TaxResult) => r.taxes.map((t) => `${t.code} ${t.rate}% on ${t.base_minor} = ${t.amount_minor}`);
const short = (r: TaxResult) => r.taxes.map((t) => [t.code, t.rate, t.amount_minor]);

describe('Part C: 27 countries and provinces', () => {
  it.each([
    [1, 'AE', undefined, [6300, 2100], [['VAT', 5, 400]], 8400],
    [16, 'AU', undefined, [5500, 2200], [['GST', 10, 700]], 7700],
    [17, 'NZ', undefined, [4600, 2300], [['GST', 15, 900]], 6900],
    [18, 'SG', undefined, [3270, 2180], [['GST', 9, 450]], 5450],
    [19, 'GB', undefined, [3000, 1200], [['VAT', 20, 700]], 4200],
    [23, 'BE', undefined, [3500, 1500], [['TVA', 21, 868]], 5000],
    [24, 'DK', undefined, [35000, 12000], [['MOMS', 25, 9400]], 47000],
    [25, 'FI', undefined, [3500, 1500], [['ALV', 25.5, 1016]], 5000],
    [26, 'EE', undefined, [3500, 1500], [['KM', 24, 968]], 5000],
    [27, 'CY', undefined, [3500, 1500], [['VAT', 19, 798]], 5000],
  ])('#%i %s', (_n, country, _r, [s, p], expected, total) => {
    const r = sale(country as string, [svc(s!), prod(p!)]);
    expect(r.inclusive).toBe(true);
    expect(short(r)).toEqual(expected);
    expect(r.totalBeforeTip).toBe(total);
  });

  it('#2 Bahrain: three decimals', () => {
    const r = sale('BH', [svc(5500), prod(2200)]);
    expect(short(r)).toEqual([['VAT', 10, 700]]);
    expect(r.totalBeforeTip).toBe(7700);
  });

  it.each([
    [3, 'QA', 6000, 2500, 8500],
    [4, 'KW', 4000, 1500, 5500],
  ])('#%i %s: no VAT', (_n, country, s, p, total) => {
    const r = sale(country, [svc(s), prod(p)]);
    expect(r.mode).toBe('tax');
    expect(r.taxes).toEqual([]);
    expect(r.totalBeforeTip).toBe(total);
  });

  it('#5 India (Maharashtra): services 5% and a 5% shampoo, CGST + SGST', () => {
    const r = sale('IN', [svc(50000), prod(30000, 5)], { region: 'MH' });
    expect(r.inclusive).toBe(false);
    expect(taxes(r)).toEqual(['CGST 2.5% on 80000 = 2000', 'SGST 2.5% on 80000 = 2000']);
    expect(r.totalBeforeTip).toBe(84000);
  });

  it.each([
    [6, ['AB'], [['GST', 5, 350]], 7350],
    [7, ['BC'], [['GST', 5, 350], ['PST', 7, 140]], 7490],
    [8, ['MB'], [['GST', 5, 350], ['RST', 7, 140]], 7490],
    [9, ['NB', 'NL', 'PE'], [['HST', 15, 1050]], 8050],
    [10, ['NS'], [['HST', 14, 980]], 7980],
    [11, ['NT', 'NU', 'YT'], [['GST', 5, 350]], 7350],
    [12, ['ON'], [['HST', 13, 910]], 7910],
    [13, ['QC'], [['GST', 5, 350], ['QST', 9.975, 698]], 8048],
    [14, ['SK'], [['GST', 5, 350], ['PST', 6, 120]], 7470],
  ])('#%i Canada %j', (_n, regionCodes, expected, total) => {
    for (const region of regionCodes) {
      const r = sale('CA', [svc(5000), prod(2000)], { region });
      expect(r.inclusive).toBe(false);
      expect(short(r)).toEqual(expected);
      expect(r.totalBeforeTip).toBe(total);
    }
  });

  it('#7 British Columbia: PST on the 20.00 product only', () => {
    expect(taxes(sale('CA', [svc(5000), prod(2000)], { region: 'BC' }))).toEqual(['GST 5% on 7000 = 350', 'PST 7% on 2000 = 140']);
  });

  it('#15 US (New York, 8.875%, services not taxed): sales tax on the product only', () => {
    const r = sale('US', [svc(4000), prod(2000)], { region: 'NY', us: [8.875, false] });
    expect(taxes(r)).toEqual(['SALES 8.875% on 2000 = 178']);
    expect(r.totalBeforeTip).toBe(6178);
  });

  it('#20 Ireland: hair 9% from 1 July 2026, product 23%', () => {
    const r = sale('IE', [svc(3500), prod(1500)]);
    expect(taxes(r)).toEqual(['VAT 9% on 3500 = 289', 'VAT 23% on 1500 = 280']);
    expect(r.totalBeforeTip).toBe(5000);
  });

  it('#21 Netherlands', () => {
    expect(taxes(sale('NL', [svc(3500), prod(1500)]))).toEqual(['BTW 9% on 3500 = 289', 'BTW 21% on 1500 = 260']);
  });

  it('#22 Luxembourg', () => {
    expect(taxes(sale('LU', [svc(3500), prod(1500)]))).toEqual(['TVA 8% on 3500 = 259', 'TVA 17% on 1500 = 218']);
  });
});

describe('Part C: edge cases', () => {
  it('#28 Ireland on 30 June 2026: hair still 13.5%', () => {
    const r = sale('IE', [svc(3500), prod(1500)], { date: '2026-06-30' });
    expect(taxes(r)).toEqual(['VAT 13.5% on 3500 = 416', 'VAT 23% on 1500 = 280']);
  });

  it('#29 Nova Scotia on 31 March 2025: HST 15%', () => {
    const r = sale('CA', [svc(5000), prod(2000)], { region: 'NS', date: '2025-03-31' });
    expect(short(r)).toEqual([['HST', 15, 1050]]);
    expect(r.totalBeforeTip).toBe(8050);
  });

  it('#30 a tip is never taxed: Ontario 50.00 + tip 10.00', () => {
    const r = sale('CA', [svc(5000)], { region: 'ON', tip: 1000 });
    expect(taxes(r)).toEqual(['HST 13% on 5000 = 650']);
    expect(r.totalBeforeTip).toBe(5650);
    expect(r.tip).toBe(1000);
    expect(r.total).toBe(6650);
  });

  it('#31 tax on the price after discount: 10% off a 50.00 haircut in Ontario', () => {
    const r = sale('CA', [svc(5000, 500)], { region: 'ON' });
    expect(r.taxable).toBe(4500);
    expect(taxes(r)).toEqual(['HST 13% on 4500 = 585']);
    expect(r.totalBeforeTip).toBe(5085);
    // The same discount on the whole sale.
    expect(sale('CA', [svc(5000)], { region: 'ON', saleDiscount: 500 }).totalBeforeTip).toBe(5085);
  });

  it('#32 an Ontario salon not registered: no tax, titled "Receipt"', () => {
    const r = sale('CA', [svc(5000), prod(2000)], { region: 'ON', registered: false });
    expect(r.mode).toBe('no_tax');
    expect(r.taxes).toEqual([]);
    expect(r.totalBeforeTip).toBe(7000);
    expect(documentTitle(profiles.find((p) => p.country_code === 'CA')!, null, r.mode)).toEqual({ key: 'receipt.receipt' });
  });

  it('#33 gift cards: none on selling one; normal tax on what it pays for', () => {
    expect(sale('GB', [{ gross: 5000, category: 'voucher' }]).taxes).toEqual([]);
    const later = sale('GB', [svc(3000)]);
    expect(short(later)).toEqual([['VAT', 20, 500]]);
    expect(later.totalBeforeTip).toBe(3000);
  });

  it('#34 cash rounding in Quebec: cash only, never in the tax', () => {
    const r = sale('CA', [svc(5000), prod(2000)], { region: 'QC' });
    const step = profiles.find((p) => p.country_code === 'CA')!.cash_rounding_minor;
    expect(r.totalBeforeTip).toBe(8048);
    expect(cashRounding(r.total, step)).toBe(2);
    expect(r.total + cashRounding(r.total, step)).toBe(8050);
    expect(short(r)).toEqual([['GST', 5, 350], ['QST', 9.975, 698]]);
    // Paid by card: no rounding (the till only rounds cash).
    expect(r.total).toBe(8048);
    expect(cashRounding(8047, step)).toBe(-2);
    expect(cashRounding(8047, profiles.find((p) => p.country_code === 'NZ')!.cash_rounding_minor)).toBe(3);
  });

  it('#35 refunding #7 in full: a credit note at the original rates, even after a rate change', () => {
    const original = sale('CA', [svc(5000), prod(2000)], { region: 'BC' });
    const changed = rates.map((r) => (r.tax_code === 'PST' && r.region_code === 'BC' ? { ...r, rate: 8 } : r));
    expect(short(sale('CA', [svc(5000), prod(2000)], { region: 'BC', rates: changed }))).toEqual([['GST', 5, 350], ['PST', 8, 160]]);
    const credit = creditNoteTaxes(original, original.totalBeforeTip);
    expect(credit.map((t) => [t.code, t.rate, t.base_minor, t.amount_minor])).toEqual([
      ['GST', 5, -7000, -350],
      ['PST', 7, -2000, -140],
    ]);
    // A part refund gives back tax in proportion and never more than was charged.
    const half = creditNoteTaxes(original, 3745);
    expect(half.map((t) => t.amount_minor)).toEqual([-175, -70]);
  });

  it('#36 a salon in Germany: "Payment record, not a tax receipt", no tax lines', () => {
    const r = sale('DE', [svc(3500), prod(1500)]);
    expect(r.mode).toBe('payment_record');
    expect(r.taxes).toEqual([]);
    expect(r.totalBeforeTip).toBe(5000);
    expect(documentTitle(null, null, r.mode)).toEqual({ key: 'receipt.paymentRecord' });
  });

  it('#37 India: numbers over 16 characters are refused; numbering restarts on 1 April', () => {
    expect(formatReceiptNo({ country: 'IN', prefix: 'BLR', seq: 123, series: 'sale', period: '2627' })).toBe('BLR/2627/00123');
    expect(formatReceiptNo({ country: 'IN', prefix: 'BLR', seq: 4, series: 'credit', period: '2627' })).toBe('CN/BLR/2627/0004');
    expect(() => formatReceiptNo({ country: 'IN', prefix: 'BANGALORE', seq: 1, series: 'sale', period: '2627' })).toThrow(ReceiptNumberTooLong);
    expect(() => formatReceiptNo({ country: 'IN', prefix: 'BLRX', seq: 1, series: 'credit', period: '2627' })).toThrow(ReceiptNumberTooLong);
    expect(receiptPeriod('IN', '2027-03-31')).toBe('2627');
    expect(receiptPeriod('IN', '2027-04-01')).toBe('2728');
    expect(receiptPeriod('AE', '2027-04-01')).toBe('all');
    expect(formatReceiptNo({ country: 'AE', prefix: 'DXB', seq: 123, series: 'sale', period: 'all' })).toBe('DXB-000123');
    expect(formatReceiptNo({ country: 'AE', prefix: 'DXB', seq: 4, series: 'credit', period: 'all' })).toBe('CN-DXB-000004');
  });
});
