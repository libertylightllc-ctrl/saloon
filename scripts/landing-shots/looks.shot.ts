/**
 * The four salon looks (owner's brief of 13 Dec 2026, part 3): the app's dashboard in each salon type's colour on a
 * computer (1280) and a phone (390), and the website's "Which Salon Are You?" cards, in English, from the demo salons of
 * demo.ts. Writes e2e-results/looks/<name>.png. Run like app.shot.ts, against a production build:
 * E2E_PORT=8300 npx playwright test -c scripts/landing-shots/playwright.config.ts looks
 */
import type { Browser, Page } from '@playwright/test';

import { admin, sellCustom } from '../../e2e/support/api';
import { expect, test } from '../../e2e/support/fixtures';
import { id, signInOwner } from '../../e2e/support/ui';
import { afternoonZone, type CurrencySet, dateIn, type Salon, SETS } from './demo';
import { localize, makeSalon, type Made } from './setup';

const OUT = 'e2e-results/looks';
const MODES = ['gents', 'ladies', 'unisex', 'wellness'] as const;
const SIZES = [
  { width: 1280, height: 800, deviceScaleFactor: 1 },
  { width: 390, height: 844, deviceScaleFactor: 2 },
] as const;

type Size = (typeof SIZES)[number];

function ok<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new Error(JSON.stringify(r.error));
  return r.data;
}

/** A day for any salon type (makeDay is the ladies salon's): two of its own services sold today, by cash and by card,
 *  and yesterday's takings, so the dashboard has numbers and a chart. */
async function aDay(made: Made, salon: Salon, set: CurrencySet, zone: string): Promise<void> {
  const { owner } = made;
  ok(await admin.from('journal_entries').update({ business_date: dateIn(zone, -2) }).eq('source_id', owner.branchId));
  for (const [i, name] of Object.keys(salon.prices ?? {}).slice(0, 2).entries()) {
    const svc = ok(await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', name).maybeSingle());
    if (!svc) continue;
    ok(await owner.client.rpc('create_sale', {
      p: {
        branch_id: owner.branchId, client_ref: crypto.randomUUID(), lines: [{ kind: 'service', service_id: svc.id, qty: 1 }], tip_minor: 0,
        payments: [{ method: i === 0 ? 'cash' : 'card', amount_minor: svc.price_minor as number }],
      },
    }));
  }
  const before = await sellCustom(owner.client, owner, { cash: set.day.yesterday });
  ok(await admin.from('sales').update({ business_date: dateIn(zone, -1) }).eq('id', before.sale_id));
  ok(await admin.from('journal_entries').update({ business_date: dateIn(zone, -1) }).eq('source_id', before.sale_id));
}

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
    await aDay(made, set.salons[mode], set, zone);
    await localize(made, 'en');
    for (const size of SIZES) {
      const page = await signedIn(browser, zone, made, size);
      await page.goto('/');
      await expect(id(page, 'home-greeting').or(page.getByText(/\d/).first()).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(2500); // fonts, pictures and the chart settle
      await page.screenshot({ path: `${OUT}/dashboard-${mode}-${size.width}.png` });
      // The week's chart sits below the first screen: today's bar is in the salon's colour.
      if (size.width === 1280) await id(page, 'home-revenue-7d').screenshot({ path: `${OUT}/chart-${mode}.png` });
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
