/**
 * The company behind Saloqo (still-open brief of 29 Nov 2026, Part 1). 1.1: a platform owner fills Console → Settings
 * → Company; a phone without the country code cannot be saved; the save is in Changes with its reason. 1.2: the name
 * shows under More and Help & support, in the terms and privacy policy, on the app's landing page and the website
 * footer (the Arabic name and address in Arabic), and the lines hide again once the name is emptied. 1.3: the licence
 * card on the Overview from 30 days before. A made-up company.
 *
 * The company is one row for the whole platform and other tests read the privacy page's address and email at the same
 * time: the real save leaves the address and support email empty, runs once (gents), and everything is emptied again
 * at the end. The lines that need an address or email are checked with the page given the made-up company as it reads
 * it (a route), which changes nothing for anyone else.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { useSite } from './support/site';
import { id, ownerOn, pickDate, tab, text } from './support/ui';

const site = useSite(8400);

const CEDAR = {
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
const EMPTY = {
  company_name: '',
  company_name_ar: '',
  company_type: '',
  company_authority: '',
  licence_number: '',
  licence_expires_on: null,
  company_address: '',
  company_address_ar: '',
  company_trn: '',
  support_email: '',
  support_phone: '',
  support_hours: '',
};
const FOOTER = /© \d{4} Cedar Labs FZ-LLC · Saloqo is a product of Cedar Labs FZ-LLC, Example Free Zone, Dubai, UAE/;
/** Right-to-left text keeps each value in its own direction (U+2066–U+2069); the words are checked without them. */
const plain = (s: string | null) => (s ?? '').replace(/[⁦-⁩]/g, '');

/** This page reads the made-up company, wherever it asks for it (the app, the website). */
const showCompany = (page: Page) => page.route('**/rest/v1/rpc/site_company', (route) => route.fulfill({ json: CEDAR }));

test('a platform owner saves the company; Changes, More and the Overview licence card follow; empty hides the line', async ({ page, mode }) => {
  test.skip(mode === 'ladies', 'one company for the whole platform: saved once');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, platform.email, platform.password);
  try {
    await page.goto('/console?tab=settings');
    const box = (key: string) => id(page, `console-company-${key}`);
    await box('company_name').fill('Cedar Labs FZ-LLC');
    await box('company_type').fill('free zone company');
    await box('company_authority').fill('Example Free Zone');
    await box('licence_number').fill('CL-0001');
    await pickDate(page, 'console-company-licence_expires_on', dubaiDate(12), dubaiDate());
    await box('company_trn').fill('100 1234 5678 9012');
    await box('support_phone').fill('04 123 4567');
    await expect(text(page, 'Start with + and the country code, for example +971 4 123 4567.')).toBeVisible();
    await expect(id(page, 'console-company-save')).toBeDisabled();
    await box('support_phone').fill('00971 4 123 4567');
    await box('support_hours').fill('Sun–Thu 9:00–18:00');
    await id(page, 'console-company-reason').fill('New licence');
    await id(page, 'console-company-save').click();
    await expect(text(page, 'Company details saved')).toBeVisible();

    // Kept as the database writes it: the phone with +, the TRN as its 15 digits.
    const { data } = await admin
      .from('platform_settings')
      .select('company_name, licence_number, licence_expires_on, company_trn, support_phone')
      .eq('id', true)
      .single()
      .throwOnError();
    expect(data).toEqual({
      company_name: 'Cedar Labs FZ-LLC',
      licence_number: 'CL-0001',
      licence_expires_on: dubaiDate(12),
      company_trn: '100123456789012',
      support_phone: '+97141234567',
    });

    // Changes: what changed, and why.
    await id(page, 'console-tab-audit').click();
    const change = page.locator('[data-testid="audit-settings:company"]').filter({ hasText: 'New licence' }).first();
    await expect(change).toContainText('Company: Legal name: — → Cedar Labs FZ-LLC');
    await expect(change).toContainText('Licence number: — → CL-0001');

    // 1.3: the Overview, 12 days before the licence date.
    await id(page, 'console-tab-overview').click();
    await expect(id(page, 'console-licence')).toContainText(/The company licence expires on .+ · in 12 days/);

    // 1.2: More names the company.
    await page.goto('/more');
    await expect(id(page, 'more-company')).toHaveText('Saloqo by Cedar Labs FZ-LLC');

    // An empty name hides the line again.
    await page.goto('/console?tab=settings');
    await box('company_name').fill('');
    await id(page, 'console-company-save').click();
    await expect(text(page, 'Company details saved')).toBeVisible();
    await page.goto('/more');
    await expect(id(page, 'more-language')).toBeVisible();
    await expect(id(page, 'more-company')).toHaveCount(0);
  } finally {
    await admin.from('platform_settings').update(EMPTY).eq('id', true).throwOnError();
  }
});

test('the app: the landing footer, the terms and privacy policy, More and Help & support; Arabic uses the Arabic name', async ({ page, mode }) => {
  await showCompany(page);
  await page.goto('/');
  await expect(id(page, 'landing-made-in')).toHaveText(FOOTER);
  await expect(id(page, 'landing-email')).toHaveText('Questions? Write to help@cedarlabs.example');

  await page.goto('/terms');
  await expect(id(page, 'legal-operator')).toContainText(
    'Saloqo is operated by Cedar Labs FZ-LLC, a free zone company registered in Example Free Zone, Dubai, United Arab Emirates (licence no. CL-0001).',
  );
  await expect(id(page, 'legal-operator')).toContainText('Address: Office 1, Building A, Example Free Zone, Dubai');
  await page.goto('/privacy');
  await expect(id(page, 'legal-who')).toContainText('Cedar Labs FZ-LLC is responsible for Saloqo');
  await expect(id(page, 'legal-privacy')).toContainText('Questions or requests, including about your data: help@cedarlabs.example');

  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await expect(id(page, 'more-company')).toHaveText('Saloqo by Cedar Labs FZ-LLC');
  await id(page, 'more-support').click();
  await expect(id(page, 'support-company')).toContainText('Support hours: Sun–Thu 9:00–18:00');
  await expect(id(page, 'support-company')).toContainText('Phone: +97141234567');
  await expect(id(page, 'support-company')).toContainText('Email: help@cedarlabs.example');

  // In Arabic: the Arabic name and address, right to left.
  await page.goto('/more');
  await id(page, 'more-language').click();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect.poll(async () => plain(await id(page, 'more-company').textContent())).toBe('Saloqo من سيدار لابز');
  await page.goto('/terms');
  await expect.poll(async () => plain(await id(page, 'legal-operator').textContent())).toContain('يُشغّل Saloqo شركة سيدار لابز');
  await expect.poll(async () => plain(await id(page, 'legal-operator').textContent())).toContain('العنوان: مكتب 1، مبنى A، دبي');
});

test('the website footer: the company line as the page opens, the Arabic name on the Arabic page, and its support email', async ({ page }) => {
  await showCompany(page);
  await page.goto(`${site()}/`);
  await expect(page.locator('footer [data-company-line]')).toHaveText(FOOTER);
  await expect(page.locator('footer [data-support-email]')).toHaveAttribute('href', 'mailto:help@cedarlabs.example');
  await expect(page.locator('footer [data-support-email]')).toHaveText('Questions? Write to help@cedarlabs.example');

  await page.goto(`${site()}/ar`);
  await expect
    .poll(async () => plain(await page.locator('footer [data-company-line]').textContent()))
    .toMatch(/^© \d{4} سيدار لابز · Saloqo منتج من سيدار لابز، Example Free Zone، دبي، الإمارات$/);
});

test('the website footer without a company: "© year Saloqo", as before', async ({ page }) => {
  await page.route('**/rest/v1/rpc/site_company', (route) => route.fulfill({ json: { ...CEDAR, company_name: '', company_name_ar: '' } }));
  await page.goto(`${site()}/`);
  await expect(page.locator('footer [data-company-line]')).toHaveText(/^© \d{4} Saloqo$/);
});
