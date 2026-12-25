/** Cancel Balance: the most that can be given back for a package is the value left with tax, as the database works it out. */
import type { TaxData } from '@/features/tax/useTaxData';

import { mostToGiveBack, type BalanceItem, type TaxBranch } from './openingBalance';

const tax = {
  profile: { country_code: 'AE', support_level: 'full', needs_region: false },
  regions: [],
  rates: [{ country_code: 'AE', region_code: null, tax_code: 'VAT', label: { en: 'VAT' }, rate: 5, rate_source: 'fixed', applies_to: ['hair_service', 'other_service', 'product'], valid_from: '2018-01-01', valid_to: null, ledger: 'tax1', office: null }],
} as unknown as TaxData;
const branch: TaxBranch = {
  vat_mode: 'on', tax_region: null, tax_inclusive: true, us_combined_rate: null, us_services_taxed: false, tax_name: 'VAT', tax_rate_bps: 500, tax2_name: null, tax2_rate_bps: 0,
};
const item = (over: Partial<BalanceItem> = {}): BalanceItem => ({ sessions: 6, used: 0, refunded: 0, expired: 0, value_minor: 54000, category: 'hair_service', ...over });

test('AED 540 left at 5% tax: at most AED 567, whether prices include tax or not', () => {
  expect(mostToGiveBack([item()], tax, branch, '2027-01-01')).toEqual({ value: 54000, most: 56700 });
  expect(mostToGiveBack([item()], tax, { ...branch, tax_inclusive: false }, '2027-01-01').most).toBe(56700);
});

test('visits used come off first; a salon without tax gives back at most the value left', () => {
  expect(mostToGiveBack([item({ used: 2 })], tax, branch, '2027-01-01')).toEqual({ value: 36000, most: 37800 });
  expect(mostToGiveBack([item({ used: 2 })], tax, { ...branch, vat_mode: 'off' }, '2027-01-01')).toEqual({ value: 36000, most: 36000 });
});
