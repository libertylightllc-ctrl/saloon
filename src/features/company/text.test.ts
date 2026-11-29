/**
 * The company's lines (still-open brief of 29 Nov 2026, Part 1.2): the full "Who we are" line only when type, free
 * zone and licence are set, the Arabic name and address on Arabic pages (isolated so they read the right way round),
 * and nothing while no name is set. A made-up company.
 */
import { i18n, initI18n } from '@/lib/i18n';
import arabic from '@/locales/ar.json';

import type { SiteCompany } from './api';
import { addressLine, byLine, companyIn, footerLine, operatorLine } from './text';

const cedar: SiteCompany = {
  company_name: 'Cedar Labs FZ-LLC',
  company_name_ar: 'سيدار لابز',
  company_type: 'free zone company',
  company_authority: 'Example Free Zone',
  licence_number: 'CL-0001',
  company_address: 'Office 1, Building A, Example Free Zone, Dubai',
  company_address_ar: 'مكتب 1، مبنى A، دبي',
  support_email: 'help@cedarlabs.example',
  support_phone: '+97141234567',
  support_hours: 'Sun–Thu 9:00–18:00',
};
const none: SiteCompany = { ...cedar, company_name: '', company_name_ar: '' };
const en = () => i18n.getFixedT('en');
const ar = () => i18n.getFixedT('ar');
const plain = (s: string | null) => (s ?? '').replace(/[⁦-⁩]/g, '');

beforeAll(async () => {
  await initI18n('en');
  if (!i18n.hasResourceBundle('ar', 'translation')) i18n.addResourceBundle('ar', 'translation', arabic);
});

it('names the company, its type, free zone and licence in the terms', () => {
  expect(operatorLine(cedar, en(), 'en')).toBe(
    'Saloqo is operated by Cedar Labs FZ-LLC, a free zone company registered in Example Free Zone, Dubai, United Arab Emirates (licence no. CL-0001).',
  );
  expect(operatorLine({ ...cedar, licence_number: '' }, en(), 'en')).toBe('Saloqo is operated by Cedar Labs FZ-LLC.');
  expect(addressLine(cedar, en(), 'en')).toBe('Address: Office 1, Building A, Example Free Zone, Dubai');
  expect(operatorLine(none, en(), 'en')).toBeNull();
  expect(addressLine(none, en(), 'en')).toBeNull();
  expect(operatorLine(undefined, en(), 'en')).toBeNull();
});

it('the footer: © year, the name and "a product of"; just "© year Saloqo" without a name', () => {
  expect(footerLine(cedar, en(), 'en', 2026)).toBe('© 2026 Cedar Labs FZ-LLC · Saloqo is a product of Cedar Labs FZ-LLC, Example Free Zone, Dubai, UAE');
  expect(footerLine({ ...cedar, company_authority: '' }, en(), 'en', 2026)).toBe('© 2026 Cedar Labs FZ-LLC · Saloqo is a product of Cedar Labs FZ-LLC, Dubai, UAE');
  expect(footerLine(none, en(), 'en', 2026)).toBe('© 2026 Saloqo');
  expect(footerLine(null, en(), 'en', 2027)).toBe('© 2027 Saloqo');
  expect(byLine(cedar, en(), 'en')).toBe('Saloqo by Cedar Labs FZ-LLC');
  expect(byLine(none, en(), 'en')).toBeNull();
});

it('Arabic pages use the Arabic name and address, each kept in its own direction', () => {
  expect(companyIn(cedar, 'ar')).toEqual({ name: 'سيدار لابز', address: 'مكتب 1، مبنى A، دبي' });
  const footer = footerLine(cedar, ar(), 'ar', 2026);
  expect(footer).toContain('⁨سيدار لابز⁩');
  expect(plain(footer)).toBe('© 2026 سيدار لابز · Saloqo منتج من سيدار لابز، Example Free Zone، دبي، الإمارات');
  expect(plain(byLine(cedar, ar(), 'ar'))).toBe('Saloqo من سيدار لابز');
  expect(plain(addressLine(cedar, ar(), 'ar'))).toBe('العنوان: مكتب 1، مبنى A، دبي');
});

it('other languages, and Arabic without an Arabic name, use the English name and address', () => {
  expect(companyIn(cedar, 'fr')).toEqual({ name: 'Cedar Labs FZ-LLC', address: 'Office 1, Building A, Example Free Zone, Dubai' });
  expect(companyIn({ ...cedar, company_name_ar: ' ', company_address_ar: '' }, 'ar')).toEqual({
    name: 'Cedar Labs FZ-LLC',
    address: 'Office 1, Building A, Example Free Zone, Dubai',
  });
});
