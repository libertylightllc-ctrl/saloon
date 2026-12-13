/**
 * The redesign's app screenshots (premium redesign brief, Part 4, test 8): the dashboard, quick sale, cash closing,
 * staff pay and a public booking page, on a computer (1280) and a phone (390), from the demo salons of demo.ts.
 * English, Hindi (its bold and number lines must show Devanagari, not empty boxes) and Arabic (right to left) by
 * default; SHOT_LANGS=en,ur picks others. Writes e2e-results/app-shots/<lang>-<width>-<name>.png. Run like
 * site.shot.ts, against a production build:
 * E2E_PORT=8300 npx playwright test -c scripts/landing-shots/playwright.config.ts app
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Browser, Locator, Page } from '@playwright/test';

import { expect, test } from '../../e2e/support/fixtures';
import { id, signInOwner } from '../../e2e/support/ui';
import { afternoonZone, dateIn, inLang, SERVICES, SETS, type Lang } from './demo';
import { localize, makeDay, makeSalon, type Made } from './setup';

const OUT = 'e2e-results/app-shots';
const SIZES = [
  { width: 1280, height: 800, deviceScaleFactor: 1 },
  { width: 390, height: 844, deviceScaleFactor: 2 },
] as const;
const langs = (process.env.SHOT_LANGS?.split(',') ?? ['en', 'hi', 'ar']) as Lang[];

type Size = (typeof SIZES)[number];

async function signedIn(browser: Browser, zone: string, made: Made, size: Size): Promise<Page> {
  // Signs in on a phone-sized window (the sign-in helper waits for the phone's tab bar), then takes the size.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: size.deviceScaleFactor, locale: 'en-US', timezoneId: zone });
  const page = await ctx.newPage();
  await page.addInitScript((mode) => localStorage.setItem('device.salonType', mode), made.salon.mode);
  await page.goto('/sign-in');
  await signInOwner(page, made.owner.email, made.owner.password);
  await page.setViewportSize({ width: size.width, height: size.height });
  return page;
}

/** Opens `path` in `lang` (the app reads its language when it starts) and waits for the screen to settle. */
async function open(page: Page, lang: Lang, path: string, ready: (p: Page) => Locator) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(ready(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2000); // fonts, pictures and charts settle
}

const digits = (p: Page) => p.getByText(/\d/).first();

test('app pictures', async ({ browser }) => {
  test.setTimeout(60 * 60_000);
  const set = SETS.usd;
  const zone = afternoonZone();
  // A salon with yesterday's closed day and today's sales (dashboard, closing, pay), and a barbershop whose booking
  // page is on.
  const salon = await makeSalon(set, set.salons.ladies, zone, set.day.opening);
  await makeDay(salon, set, dateIn(zone, -1), dateIn(zone, -2));
  const shop = await makeSalon(set, set.salons.gents, zone);
  // For the Lighthouse step after this one: the booking page's address.
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/booking-slug.txt`, shop.slug!);
  if (process.env.SLUG_ONLY) return; // only the demo salons and the booking page, for a Lighthouse comparison

  for (const size of SIZES) {
    const page = await signedIn(browser, zone, salon, size);
    const shot = (lang: Lang, name: string) => page.screenshot({ path: `${OUT}/${lang}-${size.width}-${name}.png` });
    for (const lang of langs) {
      await localize(salon, lang);
      await localize(shop, lang);
      await open(page, lang, '/', (x) => id(x, 'home-greeting').or(digits(x)).first());
      await shot(lang, 'dashboard');
      await basket(page, lang);
      await shot(lang, 'quick-sale');
      await open(page, lang, '/cash-closing', digits);
      await shot(lang, 'cash-closing');
      await open(page, lang, '/payroll', digits);
      await shot(lang, 'staff-pay');

      // The free booking page, as a customer sees it (not signed in), with a haircut picked.
      const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: size.deviceScaleFactor, locale: 'en-US', timezoneId: zone });
      const visitor = await ctx.newPage();
      await visitor.addInitScript((x) => localStorage.setItem('settings.language', x), lang);
      // "?app=1": the booking page itself, not its link-preview function (which only Vercel runs).
      await visitor.goto(`/b/${shop.slug!}?app=1`);
      await expect(id(visitor, 'booking-salon')).toBeVisible({ timeout: 30_000 });
      await id(visitor, `booking-service-${inLang(SERVICES, 'Haircut', lang)}`).click();
      await visitor.waitForTimeout(2000);
      await visitor.screenshot({ path: `${OUT}/${lang}-${size.width}-booking-page.png` });
      await ctx.close();
    }
    await page.context().close();
  }
});

/** Quick sale with the first two services in the basket, from the top. */
async function basket(page: Page, lang: Lang) {
  const add = page.locator('[data-testid^="tile-"][data-testid$="-add"]');
  await open(page, lang, '/sale', () => add.first());
  // A tapped tile's Add turns into its stepper, so the next "first" is the next tile.
  await add.first().click();
  await add.first().click();
  await page.evaluate(() => document.querySelectorAll('*').forEach((el) => el.scrollTop > 0 && el.scrollTo({ top: 0 })));
  await page.waitForTimeout(800);
}
