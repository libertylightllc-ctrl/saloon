/**
 * The four salon looks (owner's brief of 13 Dec 2026, part 3): the app's dashboard in each salon type's colour on a
 * computer (1280) and a phone (390), and the website's "Which Salon Are You?" cards, in English, from the demo salons of
 * demo.ts. Writes e2e-results/looks/<name>.png. Run like app.shot.ts, against a production build:
 * E2E_PORT=8300 npx playwright test -c scripts/landing-shots/playwright.config.ts looks
 */
import type { Browser, Page } from '@playwright/test';

import { expect, test } from '../../e2e/support/fixtures';
import { id, signInOwner } from '../../e2e/support/ui';
import { afternoonZone, dateIn, SETS } from './demo';
import { localize, makeDay, makeSalon, type Made } from './setup';

const OUT = 'e2e-results/looks';
const MODES = ['gents', 'ladies', 'unisex', 'wellness'] as const;
const SIZES = [
  { width: 1280, height: 800, deviceScaleFactor: 1 },
  { width: 390, height: 844, deviceScaleFactor: 2 },
] as const;

type Size = (typeof SIZES)[number];

async function signedIn(browser: Browser, zone: string, made: Made, size: Size): Promise<Page> {
  // Signs in on a phone-sized window (the sign-in helper waits for the phone's tab bar), then takes the size.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: size.deviceScaleFactor, locale: 'en-US', timezoneId: zone });
  const page = await ctx.newPage();
  await page.addInitScript((mode) => {
    localStorage.setItem('device.salonType', mode);
    localStorage.setItem('settings.language', 'en');
  }, made.salon.mode);
  await page.goto('/sign-in');
  await signInOwner(page, made.owner.email, made.owner.password);
  await page.setViewportSize({ width: size.width, height: size.height });
  return page;
}

test('the four salon looks', async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  const set = SETS.usd;
  const zone = afternoonZone();
  for (const mode of MODES) {
    // Yesterday's closed day and today's sales, so the dashboard has its numbers and chart.
    const made = await makeSalon(set, set.salons[mode], zone, set.day.opening);
    await makeDay(made, set, dateIn(zone, -1), dateIn(zone, -2));
    await localize(made, 'en');
    for (const size of SIZES) {
      const page = await signedIn(browser, zone, made, size);
      await page.goto('/');
      await expect(id(page, 'home-greeting').or(page.getByText(/\d/).first()).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(2500); // fonts, pictures and the chart settle
      await page.screenshot({ path: `${OUT}/dashboard-${mode}-${size.width}.png` });
      await page.context().close();
    }
  }

  // The website's salon cards (not signed in).
  for (const size of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor, locale: 'en-US' });
    const page = await ctx.newPage();
    await page.goto('/');
    const cards = page.locator('#types');
    await cards.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    await cards.screenshot({ path: `${OUT}/website-cards-${size.width}.png` });
    await ctx.close();
  }
});
