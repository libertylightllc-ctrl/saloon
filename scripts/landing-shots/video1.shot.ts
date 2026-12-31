/**
 * The screens of help video 1, "Log In And Put Saloqo On Your Home Screen" (owner, 31 Dec 2026): the website in a
 * phone's browser, then the app from its own icon, with the made-up ladies salon of demo.ts. Writes
 * e2e-results/site-shots/video1/<name>.png and boxes.json (where each button is, in CSS pixels). Run like site.shot.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Browser, Locator, Page } from '@playwright/test';

import { expect, test } from '../../e2e/support/fixtures';
import { field, id } from '../../e2e/support/ui';
import { afternoonZone, dateIn, SETS } from './demo';
import { makeDay, makeSalon } from './setup';

const OUT = 'e2e-results/site-shots/video1';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const boxes: Record<string, unknown> = {};

const phone = async (browser: Browser, userAgent: string, height: number, zone: string) =>
  (await browser.newContext({ viewport: { width: 390, height }, deviceScaleFactor: 3, userAgent, hasTouch: true, locale: 'en-US', timezoneId: zone })).newPage();

async function shot(page: Page, name: string, tap?: Locator) {
  await page.waitForTimeout(900);
  if (tap) boxes[name] = await tap.boundingBox();
  await page.screenshot({ path: `${OUT}/${name}.png`, caret: 'hide' });
}

test('help video 1', async ({ browser }) => {
  test.setTimeout(20 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const set = SETS.usd;
  const zone = afternoonZone();
  const made = await makeSalon(set, set.salons.ladies, zone, set.day.opening);
  await makeDay(made, set, dateIn(zone, -1), dateIn(zone, -2));

  // The website, below the status bar and beside the browser's own bar.
  for (const [name, agent, height] of [['iphone-site', IPHONE, 600], ['android-site', ANDROID, 604]] as const) {
    const page = await phone(browser, agent, height, zone);
    await page.goto('/site/en.html');
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await shot(page, name);
    await page.context().close();
  }

  // The app, opened from its icon: one sign-in, then Home.
  const page = await phone(browser, IPHONE, 660, zone);
  await page.addInitScript(() => {
    localStorage.setItem('device.salonType', 'ladies');
    localStorage.setItem('settings.language', 'en');
  });
  // Google sign-in is on at saloqo.com and off on a test machine: the page as owners see it.
  await page.route('**/auth/v1/settings*', async (route) => {
    const answer = await route.fetch();
    const body = await answer.json();
    await route.fulfill({ response: answer, json: { ...body, external: { ...body.external, google: true } } });
  });
  await page.goto('/sign-in');
  await id(page, 'sign-in-as-owner').click();
  const email = field(page, 'email');
  const password = field(page, 'password');
  await expect(email).toBeVisible();
  const google = id(page, 'google-sign-in');
  await expect(google).toBeVisible();
  await shot(page, 'sign-in-google', google);
  await shot(page, 'sign-in-empty', email);
  const typed = 'maria@example.com';
  for (const n of [3, 6, 10, 13, typed.length]) {
    await email.fill(typed.slice(0, n));
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${OUT}/email-${n}.png`, caret: 'hide' });
  }
  await shot(page, 'sign-in-email', password);
  for (const n of [3, 6, 10]) {
    await password.fill('x'.repeat(n));
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${OUT}/password-${n}.png`, caret: 'hide' });
  }
  await id(page, 'sign-in-submit').scrollIntoViewIfNeeded();
  await shot(page, 'sign-in-ready', id(page, 'sign-in-submit'));
  await email.fill(made.owner.email);
  await password.fill(made.owner.password);
  await id(page, 'sign-in-submit').click();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(3000);
  await shot(page, 'home');
  writeFileSync(`${OUT}/boxes.json`, JSON.stringify(boxes, null, 1));
});
