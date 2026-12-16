/**
 * Review screenshots for the Google review job (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). A made-up salon on a test database, in English, Arabic and Urdu at 390 px and 320 px: Home's
 * Finish Setting Up card back with Not Now; Settings → Branch → Google Review empty, with a wrong link, saved; the
 * receipt link page with the line and QR code; the website's staff line. Pictures go to
 * e2e-results/r1/google-review/<look>/<lang>/<picture>-<size>.jpg; the WhatsApp message to <lang>/whatsapp.txt.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Locator, Page } from '@playwright/test';

import { admin, createOwner, createStaff } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
const LANGS = ['en', 'ar', 'ur'] as const;
const OUT = 'e2e-results/r1/google-review';
const LINK = 'https://g.page/r/CabcDEF123/review';

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(700);
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
}

/** The part of the screen around `target`, brought into view. */
async function shotOf(page: Page, target: Locator, dir: string, file: string) {
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await target.scrollIntoViewIfNeeded();
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 76 });
}

for (const lang of LANGS) {
  test(`Google review, ${lang}`, async ({ browser, mode }) => {
    const dir = `${OUT}/${mode}/${lang}`;
    const owner = await createOwner(mode, { openingCash: 10_000 });
    await createStaff(owner, 'staff');
    await admin.from('suppliers').insert({ business_id: owner.businessId, name: 'Gulf Beauty Supplies' });
    const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single();
    await admin
      .from('branches')
      .update({
        settings: { ...(branch!.settings as object), tax_confirmed: true, opening_cash_set: true, opening_stock_set: true },
        receipt_language: lang,
        receipt_language_2: lang === 'en' ? 'ar' : null,
      })
      .eq('id', owner.branchId);

    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai' });
    const page = await context.newPage();
    await ownerOn(page, mode, owner.email, owner.password);
    await setLanguage(page, lang);

    // Home: Finish Setting Up is back with the one new step and Not Now.
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/');
      await expect(id(page, 'home-setup')).toBeVisible({ timeout: 30_000 });
      await shotOf(page, id(page, 'home-setup'), dir, `home-setup-${size.name}`);
    }

    // Settings → Branch → Google Review: empty; a link that is not Google's; saved and on.
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/settings/branch');
      await expect(id(page, 'google-review')).toBeVisible({ timeout: 30_000 });
      await shotOf(page, id(page, 'google-review'), dir, `settings-empty-${size.name}`);
      await id(page, 'google-review-link').fill('https://example.com/our-reviews');
      await id(page, 'google-review-save').click();
      await page.waitForTimeout(500);
      await shotOf(page, id(page, 'google-review-link'), dir, `settings-wrong-${size.name}`);
      await id(page, 'google-review-link').fill(LINK);
      await shotOf(page, id(page, 'google-review-link'), dir, `settings-typed-${size.name}`);
    }
    await id(page, 'google-review-save').click();
    await expect.poll(async () => (await admin.from('branches').select('google_review_on').eq('id', owner.branchId).single()).data?.google_review_on).toBe(true);
    await page.waitForTimeout(4_000); // the "saved" message has gone
    for (const size of SIZES) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/settings/branch');
      await expect(id(page, 'google-review-switch')).toBeVisible({ timeout: 30_000 });
      await shotOf(page, id(page, 'google-review'), dir, `settings-on-${size.name}`);
      await shotOf(page, id(page, 'google-review-rules'), dir, `settings-on-end-${size.name}`);
    }

    // A sale with no customer: its receipt carries the line and QR code; the receipt link page shows them.
    const { data: svc } = await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
    const { data: sold, error } = await owner.client.rpc('create_sale', {
      p: {
        branch_id: owner.branchId,
        client_ref: crypto.randomUUID(),
        lines: [{ kind: 'service', service_id: svc!.id, qty: 1 }],
        payments: [{ method: 'cash', amount_minor: svc!.price_minor }],
      },
    });
    if (error) throw error;
    const saleId = (sold as { sale_id: string }).sale_id;
    const { data: asked } = await owner.client.rpc('receipt_review_link', { p_sale: saleId });
    expect(asked).toBe(LINK);
    const { data: sale } = await admin.from('sales').select('receipt_token').eq('id', saleId).single();
    const visitor = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai' });
    const customer = await visitor.newPage();
    await customer.goto('/welcome');
    await setLanguage(customer, lang);
    for (const size of SIZES) {
      await customer.setViewportSize({ width: size.width, height: size.height });
      await customer.goto(`/r/${sale!.receipt_token}`);
      const frame = customer.frameLocator('iframe[data-receipt-view]');
      await expect(frame.locator(`[data-review="${LINK}"]`)).toBeVisible({ timeout: 30_000 });
      await shotOf(customer, customer.locator('iframe[data-receipt-view]'), dir, `link-page-${size.name}`);
      await frame.locator(`[data-review="${LINK}"]`).scrollIntoViewIfNeeded();
      await settle(customer);
      await customer.screenshot({ path: `${dir}/link-page-end-${size.name}.jpg`, type: 'jpeg', quality: 76 });
    }

    // The website's staff line ("salary proof").
    for (const size of SIZES) {
      await customer.setViewportSize({ width: size.width, height: size.height });
      await customer.goto('/welcome');
      await expect(id(customer, 'landing-feature-staff')).toBeVisible({ timeout: 30_000 });
      await shotOf(customer, id(customer, 'landing-feature-staff'), dir, `website-staff-${size.name}`);
    }
    writeFileSync(`${dir}/staff-line.txt`, (await id(customer, 'landing-feature-staff').innerText()).trim());
    await visitor.close();

    // The WhatsApp message, as the app sends it (receipts on WhatsApp), from a new sale with no customer.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/settings/branch');
    await id(page, 'branch-receipt-whatsapp').click();
    await id(page, 'branch-save').click();
    await page.waitForTimeout(1_500);
    await page.goto('/sale');
    await id(page, `tile-${SERVICE[mode].name}-add`).click();
    await id(page, 'checkout').click();
    await id(page, 'save-sale').click();
    await expect(id(page, 'sale-done')).toBeVisible();
    await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
    const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'share-receipt').click()]);
    await popup.waitForLoadState();
    writeFileSync(`${dir}/whatsapp.txt`, new URL(popup.url()).searchParams.get('text') ?? '');
    await popup.close();
    await context.close();
  });
}
