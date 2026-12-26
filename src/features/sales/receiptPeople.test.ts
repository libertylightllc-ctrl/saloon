/**
 * The words and names of a receipt from before tax by country (receiptLabels), and who worked on a sale: a pet salon's
 * customer is a Pet Parent in every language, and a shared pet service names the groomer and the bather (A–Z fixes).
 */
import { createInstance, type TFunction } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

import { staffNames } from './staff';
import { receiptLabels } from './useReceipt';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const sale = { vat_mode: 'off', tax_inclusive: true, tax_rate_bps: 0, tax2_name: null, tax2_rate_bps: 0 };

it.each(Object.entries({ en, ar, hi, ur, es, fr, pt }))('%s: a pet salon has its own word, the others keep theirs', async (lng, words) => {
  const i18n = createInstance();
  await i18n.init({ lng, fallbackLng: false, resources: { [lng]: { translation: words } }, interpolation: { escapeValue: false } });
  const t = i18n.getFixedT(lng) as unknown as TFunction;
  expect(receiptLabels(t, { ...sale, branches: { mode: 'pets' } }).customer).toBe(words.pets.parent);
  expect(receiptLabels(t, { ...sale, branches: { mode: 'ladies' } }).customer).toBe(words.sale.customer);
  expect(receiptLabels(t, sale).customer).toBe(words.sale.customer);
  expect(words.pets.parent).not.toBe(words.sale.customer);
});

it('names the groomer, then the bather, once each', () => {
  const line = (groomer: string, bather?: string) => ({
    employees: { full_name: groomer },
    sale_line_shares: bather ? { employees: { full_name: bather } } : null,
  });
  expect(staffNames({ employees: { full_name: 'Sami' }, sale_lines: [line('Sami', 'Bina'), line('Sami', 'Bina'), line('Sami')] })).toBe('Sami, Bina');
  expect(staffNames({ employees: { full_name: 'Sami' }, sale_lines: [line('Sami')] })).toBe('Sami');
});
