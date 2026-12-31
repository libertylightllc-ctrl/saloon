/**
 * The screens of help video 2, "Set Up Your Salon" (owner, 31 Dec 2026): from "Try It Free" on the website to the new
 * salon's Home, as a new owner of a made-up barbershop in Dubai goes through them. Writes
 * e2e-results/site-shots/video2/<name>.png and boxes.json (where each button is, in CSS pixels).
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Locator, Page } from '@playwright/test';

import { expect, test } from '../../e2e/support/fixtures';
import { field, id } from '../../e2e/support/ui';

const OUT = 'e2e-results/site-shots/video2';
const PHONE = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const SHOP = { owner: 'Omar', email: 'omar@example.com', name: 'Blue Door Barbershop', branch: 'Al Barsha', address: 'Shop 4, Al Barsha, Dubai' };
const boxes: Record<string, unknown> = {};

async function shot(page: Page, name: string, tap?: Locator) {
  await page.waitForTimeout(900);
  if (tap) boxes[name] = await tap.boundingBox();
  await page.screenshot({ path: `${OUT}/${name}.png`, caret: 'hide' });
}
/** Types a text a few letters at a time, a picture each time: <name>-1.png … <name>-<n>.png. */
async function type(page: Page, name: string, input: Locator, text: string, parts = 4) {
  for (let i = 1; i <= parts; i++) {
    await input.fill(text.slice(0, Math.ceil((text.length * i) / parts)));
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${OUT}/${name}-${i}.png`, caret: 'hide' });
  }
}

test('help video 2', async ({ browser }) => {
  test.setTimeout(20 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 604 }, deviceScaleFactor: 3, userAgent: PHONE, hasTouch: true, locale: 'en-US', timezoneId: 'Asia/Dubai' });
  const page = await context.newPage();
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country: 'AE' } }));
  // Google sign-in is on at saloqo.com and off on a test machine: the page as owners see it.
  await page.route('**/auth/v1/settings*', async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    await route.fulfill({ response: answer, json: { ...body, external: { ...body.external, google: true } } });
  });

  await page.goto('/site/en.html');
  await page.waitForLoadState('networkidle').catch(() => undefined);
  const free = page.locator('main a[href="#types"], .hero a[href="#types"]').first();
  await shot(page, 'site', free);
  await free.click();
  const barber = page.locator('.type-card[data-type="gents"]');
  await expect(barber).toBeVisible();
  await page.waitForTimeout(900);
  await shot(page, 'types', barber);
  await barber.click();

  // The account.
  const email = field(page, 'email');
  await expect(email).toBeVisible({ timeout: 40_000 });
  const google = id(page, 'google-sign-in');
  await expect(google).toBeVisible();
  await shot(page, 'account-google', google);
  await field(page, 'name').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(page, 'account-empty', field(page, 'name'));
  await type(page, 'account-name', field(page, 'name'), SHOP.owner, 2);
  await type(page, 'account-email', email, SHOP.email, 4);
  await type(page, 'account-password', field(page, 'password'), 'Blue-door-1', 3);
  const create = id(page, 'sign-up-submit');
  await create.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(page, 'account-ready', create);
  await create.click();

  // The five steps of the setup.
  const next = id(page, 'setup-next');
  await expect(next).toBeVisible({ timeout: 40_000 });
  await shot(page, 'type-chosen', next);
  await next.click();
  const business = field(page, 'businessName');
  await expect(business).toBeVisible();
  await shot(page, 'business-empty', business);
  await type(page, 'business', business, SHOP.name, 5);
  await shot(page, 'business-ready', next);
  await next.click();
  await expect(id(page, 'setup-country-picked')).toContainText('United Arab Emirates');
  await shot(page, 'country', id(page, 'setup-country-picked'));
  boxes.countryNext = await next.boundingBox();
  await next.click();
  const branch = field(page, 'branchName');
  await expect(branch).toBeVisible();
  await shot(page, 'branch-empty', branch);
  await type(page, 'branch-name', branch, SHOP.branch, 3);
  await type(page, 'branch-address', field(page, 'address'), SHOP.address, 4);
  const days = page.getByText('Open Days', { exact: true });
  await days.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await page.mouse.wheel(0, -40);
  await shot(page, 'days', days);
  boxes.hours = await id(page, 'setup-hours').first().boundingBox().catch(() => null);
  boxes.hoursLabel = await page.getByText('Opening Hours', { exact: true }).boundingBox().catch(() => null);
  boxes.daysNext = await next.boundingBox();
  await next.click();
  const vat = id(page, 'setup-vat');
  await expect(vat).toBeVisible();
  await shot(page, 'tax-off', vat);
  await vat.click();
  await shot(page, 'tax-on', vat);
  await vat.click();
  await shot(page, 'tax-ready', next);
  await next.click();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(3500);
  await shot(page, 'home');
  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, 420);
  await shot(page, 'home-2');
  await page.mouse.wheel(0, 420);
  await shot(page, 'home-3');
  writeFileSync(`${OUT}/boxes.json`, JSON.stringify(boxes, null, 1));
});
