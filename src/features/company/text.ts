/**
 * The company's lines (still-open brief of 29 Nov 2026, Part 1.2), in the reader's language: the Arabic name and
 * address on Arabic pages when they are set, the English ones everywhere else. Each line is null while its field is
 * empty, so it is not shown.
 */
import type { TFunction } from 'i18next';

import { brand } from '@/config/brand';
import { isolateForRtl } from '@/lib/i18n';

import type { SiteCompany } from './api';

type Translate = TFunction;
type Company = Pick<SiteCompany, 'company_name' | 'company_name_ar' | 'company_type' | 'company_authority' | 'licence_number' | 'company_address' | 'company_address_ar'>;

const clean = (v: string | null | undefined) => (v ?? '').trim();

/** The legal name and address to print in this language. */
export function companyIn(c: Company | null | undefined, language: string): { name: string; address: string } {
  if (!c) return { name: '', address: '' };
  const arabic = language === 'ar';
  return {
    name: (arabic && clean(c.company_name_ar)) || clean(c.company_name),
    address: (arabic && clean(c.company_address_ar)) || clean(c.company_address),
  };
}

/**
 * The terms' and privacy policy's "Who we are" line: "Saloqo is operated by <name>, a <type> registered in <free
 * zone>, Dubai, United Arab Emirates (licence no. <number>)." with the full form only when type, free zone and
 * licence are all set; "Saloqo is operated by <name>." otherwise.
 */
export function operatorLine(c: Company | null | undefined, t: Translate, language: string): string | null {
  const { name } = companyIn(c, language);
  if (!c || !name) return null;
  const full = clean(c.company_type) && clean(c.company_authority) && clean(c.licence_number);
  return full
    ? t('legal.operator.full', { app: brand.appName, name, type: clean(c.company_type), zone: clean(c.company_authority), licence: clean(c.licence_number) })
    : t('legal.operator.short', { app: brand.appName, name });
}

/** "Address: …", under the "Who we are" line. */
export function addressLine(c: Company | null | undefined, t: Translate, language: string): string | null {
  const { name, address } = companyIn(c, language);
  return name && address ? t('legal.operator.address', { address }) : null;
}

/** "Saloqo by <name>" (More, Help & support). */
export function byLine(c: Company | null | undefined, t: Translate, language: string): string | null {
  const { name } = companyIn(c, language);
  return name ? t('more.by', { app: brand.appName, company: name }) : null;
}

/** The footer: "© 2026 <name> · Saloqo is a product of <name>, <free zone>, Dubai, UAE"; "© 2026 Saloqo" without one. */
export function footerLine(c: Company | null | undefined, t: Translate, language: string, year: number): string {
  const { name } = companyIn(c, language);
  if (!c || !name) return `© ${year} ${brand.appName}`;
  const zone = clean(c.company_authority);
  const product = zone
    ? t('auth.landing.footer.productOf', { app: brand.appName, company: name, zone })
    : t('auth.landing.footer.productOfNoZone', { app: brand.appName, company: name });
  return `© ${year} ${isolateForRtl(name, language)} · ${product}`;
}
