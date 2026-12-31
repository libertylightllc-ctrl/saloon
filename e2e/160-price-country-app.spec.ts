/**
 * Prices by country inside the app, and the website's footer under Privacy, Terms and Contact (owner, 31 Dec 2026):
 * the price question on Contact and the first steps of setup show only the price of one country, whose it is, and no word about
 * any other. The switch for the plans belongs to every test in the database, so the public price list is stood in for.
 */
import type { Page } from '@playwright/test';

import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { PRICES } from './support/plansApi';
import { chooseType, field, id } from './support/ui';

const from = async (page: Page, country: string | null) => {
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));
  await page.route('**/rest/v1/rpc/price_list*', (route) => route.fulfill({ json: PRICES }));
};
const NAMED = /lower prices?|lower-prices|cheaper|20 countries|standard prices?/i;

for (const [country, starter, team, other] of [
  ['AE', '9.99', '29.99', '13.99'],
  ['IN', '5.99', '13.99', '29.99'],
  ['PK', '5.99', '13.99', '29.99'],
  ['GB', '9.99', '29.99', '13.99'],
  [null, '9.99', '29.99', '13.99'],
] as const) {
  test(`the price question on Contact, for a visitor from ${country ?? 'an unknown country'}: that country's price only`, async ({ page }) => {
    await from(page, country);
    await page.goto('/contact');
    await expect(id(page, 'faq-forgotPassword')).toBeVisible({ timeout: 40_000 });
    if (await id(page, 'faq-all').count()) await id(page, 'faq-all').click();
    await id(page, 'faq-price').click();
    const answer = id(page, 'faq-price-answer');
    await expect(answer).toContainText(`USD\u00a0${starter}`);
    await expect(answer).toContainText(`USD\u00a0${team}`);
    await expect(answer).not.toContainText(other);
    await expect(answer).not.toContainText(NAMED);
  });
}

test('setup shows the price of the country picked, that nothing is paid now, and which mobile number is needed later', async ({ page, mode }) => {
  await from(page, 'GB');
  await chooseType(page, mode);
  await id(page, 'link-sign-up').click();
  await field(page, 'name').fill('Price Owner');
  await field(page, 'email').fill(`price-${uid()}@e2e.test`);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  await id(page, 'setup-next').click();
  await field(page, 'businessName').fill('Price Test Salon');
  if (await field(page, 'ownerPhone').count()) await field(page, 'ownerPhone').fill('');
  await id(page, 'setup-next').click();
  const card = id(page, 'setup-price');
  const pick = async (search: string, code: string) => {
    await id(page, 'setup-country-search').fill(search);
    await id(page, `setup-country-${code}`).click();
  };
  await pick('kingdom', 'GB');
  await expect(card).toContainText('Prices are for salons in the United Kingdom.');
  await expect(id(page, 'setup-price-starter')).toContainText('USD\u00a09.99 a month');
  await expect(id(page, 'setup-price-team')).toContainText('USD\u00a089.97');
  await expect(card).toContainText('Nothing to pay now.');
  await expect(id(page, 'setup-price-phone')).toHaveCount(0);
  if (process.env.E2E_SHOTS) await card.screenshot({ path: `e2e-results/shots/setup-price-uk-${mode}.png` });
  await pick('india', 'IN');
  await expect(card).toContainText('Prices are for salons in India.');
  await expect(id(page, 'setup-price-starter')).toContainText('USD\u00a05.99 a month');
  await expect(id(page, 'setup-price-phone')).toContainText('mobile number from the country of your salon');
  await expect(card).not.toContainText(NAMED);
  await card.scrollIntoViewIfNeeded();
  if (process.env.E2E_SHOTS) {
    await card.screenshot({ path: `e2e-results/shots/setup-price-india-${mode}.png` });
    await page.screenshot({ path: `e2e-results/shots/setup-price-page-${mode}.png` });
  }
});

test('Privacy, Terms and Contact end with the website’s footer, in every language and size', async ({ page, mode }) => {
  test.setTimeout(400_000);
  const built = await (await page.request.get('/site/footer-en.html')).text();
  test.skip(!built.includes('data-site-footer'), 'the development server has no built website');
  await page.route('**/rest/v1/rpc/site_contact*', (route) => route.fulfill({ json: { whatsapp_number: '+971500000001', whatsapp_message: 'Hello' } }));
  await page.route('**/rest/v1/rpc/site_company*', (route) => route.fulfill({ json: { company_name: 'Cedar Labs FZ-LLC', company_name_ar: '', company_authority: '', support_email: 'help@example.com' } }));
  for (const path of ['/privacy', '/terms', '/contact']) {
    for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
      if (page.url() === 'about:blank') await page.goto(path);
      await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
      for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
        const at = `${path} ${lang} ${size}`;
        await page.setViewportSize({ width, height });
        await page.goto(path);
        const footer = page.locator('[data-site-footer]');
        await expect(footer, at).toHaveCount(1, { timeout: 40_000 });
        await expect(footer, at).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
        await expect(footer.locator('.talk'), at).toHaveCount(4);
        await expect(footer.locator('a[data-wa-link]').first(), at).toHaveAttribute('href', /^https:\/\/wa\.me\/971500000001\?text=/);
        await expect(footer.locator('[data-company-line]'), at).toContainText('Cedar Labs FZ-LLC');
        await expect(footer.locator('[data-support-email]').first(), at).toHaveAttribute('href', 'mailto:help@example.com');
        await expect(footer.locator('.kind'), at).toHaveCount(5);
        await footer.locator('.company').scrollIntoViewIfNeeded();
        const found = await footer.evaluate((f) => ({
          out: [...f.querySelectorAll('*')].map((e) => [e, e.getBoundingClientRect()] as const).filter(([, r]) => r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5)).map(([e]) => e.outerHTML.slice(0, 80)),
          full: Math.round(f.querySelector('footer')!.getBoundingClientRect().width),
          bar: innerWidth - document.documentElement.clientWidth,
          pictures: [...f.querySelectorAll('img')].filter((i) => i.complete && !i.naturalWidth).length,
        }));
        expect(found.out, at).toEqual([]);
        expect(found.pictures, at).toBe(0);
        expect(found.full, at).toBeGreaterThanOrEqual(width - 20);
        if (process.env.E2E_SHOTS && mode === 'ladies' && ['en', 'ar'].includes(lang)) {
          // The page's end and the whole footer, on a screen tall enough for both (the page scrolls inside the app).
          await page.setViewportSize({ width, height: size === 'phone' ? 1900 : 1300 });
          await footer.locator('.company').scrollIntoViewIfNeeded();
          await page.waitForTimeout(700);
          await page.screenshot({ path: `e2e-results/shots/pagefoot-${path.slice(1)}-${lang}-${size}.png` });
        }
      }
    }
  }
  // Another language from the footer is kept, and its page opens.
  await page.goto('/privacy');
  await page.locator('[data-site-footer] a[data-lang="es"]').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('settings.language'))).toBe('es');
});
