/**
 * Review screenshots for website notifications (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). A made-up salon on a test database, in English, Arabic and Urdu at 390 px and 320 px: the Home
 * card; More → Notifications Off, On, Blocked and the iPhone guide; "Add Saloqo To Your Phone" on each device.
 * Pictures go to e2e-results/r1/webpush/<look>/<lang>/<picture>-<size>.jpg.
 */
import { mkdirSync } from 'node:fs';

import type { Browser, Page } from '@playwright/test';

import { createOwner, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';
import { AGENTS, fakeBrowserPush, pushDevice, TOUCH } from './support/webPush';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
const LANGS = ['en', 'ar', 'ur'] as const;
const OUT = 'e2e-results/r1/webpush';

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(700);
}

/** The screen as seen; when it scrolls, a second picture of its end (`-end`). */
async function shot(page: Page, dir: string, file: string) {
  await settle(page);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 74 });
  const scrolled = await page.evaluate(() => {
    let best: Element | null = null;
    let room = 40;
    for (const el of document.querySelectorAll('*')) {
      const r = el.scrollHeight - el.clientHeight;
      const style = getComputedStyle(el);
      if (r > room && /(auto|scroll)/.test(style.overflowY) && !el.closest('[aria-hidden="true"]')) {
        best = el;
        room = r;
      }
    }
    if (!best) return false;
    best.scrollTop = best.scrollHeight;
    return true;
  });
  if (scrolled) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/${file}-end.jpg`, type: 'jpeg', quality: 74 });
  }
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
}

async function deviceOn(browser: Browser, kind: keyof typeof AGENTS, owner: Owner, mode: 'gents' | 'ladies', lang: string, push = false) {
  const context = await browser.newContext({
    userAgent: AGENTS[kind],
    viewport: { width: 390, height: 844 },
    hasTouch: TOUCH[kind],
    locale: 'en-US',
    timezoneId: 'Asia/Dubai',
  });
  if (push) await fakeBrowserPush(context, pushDevice());
  const page = await context.newPage();
  await ownerOn(page, mode, owner.email, owner.password);
  await setLanguage(page, lang);
  return { context, page };
}

async function at(page: Page, size: (typeof SIZES)[number], path: string, mark: string) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(path);
  await expect(id(page, mark)).toBeVisible({ timeout: 30_000 });
}

for (const lang of LANGS) {
  test(`website notifications, ${lang}`, async ({ browser, mode }) => {
    const owner = await createOwner(mode);
    const dir = `${OUT}/${mode}/${lang}`;

    // Chrome on Android: the card, then Off, Blocked and On; its own steps to add Saloqo.
    const android = await deviceOn(browser, 'androidChrome', owner, mode, lang, true);
    for (const size of SIZES) {
      await at(android.page, size, '/', 'home-alerts-card');
      await id(android.page, 'home-alerts-card').scrollIntoViewIfNeeded();
      await settle(android.page);
      mkdirSync(dir, { recursive: true });
      await android.page.screenshot({ path: `${dir}/home-card-${size.name}.jpg`, type: 'jpeg', quality: 74 });
      await at(android.page, size, '/notification-settings', 'push-state-off');
      await shot(android.page, dir, `off-${size.name}`);
    }
    await android.page.evaluate(() => localStorage.setItem('e2e_permission', 'denied'));
    for (const size of SIZES) {
      await at(android.page, size, '/notification-settings', 'push-state-blocked');
      await shot(android.page, dir, `blocked-${size.name}`);
    }
    // Allowed again, then turned on with the button, as a person would.
    await android.page.evaluate(() => localStorage.removeItem('e2e_permission'));
    await at(android.page, SIZES[0], '/notification-settings', 'push-state-off');
    await id(android.page, 'push-turn-on').click();
    await expect(id(android.page, 'push-state-on')).toBeVisible();
    await android.page.waitForTimeout(4_000); // the "Notifications are on" message has gone
    for (const size of SIZES) {
      await at(android.page, size, '/notification-settings', 'push-state-on');
      await shot(android.page, dir, `on-${size.name}`);
      await at(android.page, size, '/add-to-phone', 'add-to-phone-androidChrome');
      await shot(android.page, dir, `add-androidChrome-${size.name}`);
    }
    await android.context.close();

    // iPhone Safari outside the Home Screen: the card, the guide, and its steps.
    const iphone = await deviceOn(browser, 'iphoneSafari', owner, mode, lang);
    for (const size of SIZES) {
      await at(iphone.page, size, '/notification-settings', 'push-iphone-guide');
      await shot(iphone.page, dir, `iphone-guide-${size.name}`);
      await at(iphone.page, size, '/add-to-phone', 'add-to-phone-iphoneSafari');
      await shot(iphone.page, dir, `add-iphoneSafari-${size.name}`);
    }
    await iphone.context.close();

    // The other devices' steps.
    for (const kind of ['iphoneChrome', 'macSafari', 'computerChrome', 'computerEdge'] as const) {
      const other = await deviceOn(browser, kind, owner, mode, lang);
      for (const size of SIZES) {
        await at(other.page, size, '/add-to-phone', `add-to-phone-${kind}`);
        await shot(other.page, dir, `add-${kind}-${size.name}`);
      }
      await other.context.close();
    }
  });
}
