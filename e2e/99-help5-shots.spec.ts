/**
 * Review screenshots for Help A to Z part 5 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). A made-up salon on a test database, at 390 px, both looks, in English, Arabic, Urdu and
 * Spanish: Getting Started on Home, an article with In Your Salon, and the Console's help cards. Pictures go to
 * e2e-results/help5/<look>/<lang>/<picture>-390.jpg.
 */
import type { Locator, Page } from '@playwright/test';

import { admin, createOwner, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 1_200_000 });

const LANGS = ['en', 'ar', 'ur', 'es'] as const;

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(700);
}

async function shot(page: Page, target: Locator, file: string) {
  await expect(target).toBeVisible({ timeout: 30_000 });
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await page.screenshot({ path: `${file}.jpg`, type: 'jpeg', quality: 76 });
}

for (const lang of LANGS) {
  test(`Help part 5, ${lang}`, async ({ browser, mode }) => {
    const dir = `e2e-results/help5/${mode}/${lang}`;
    const owner = await createOwner(mode);
    await makePlatformAdmin(owner.email);
    const { data: branch } = await admin
      .from('branches')
      .select('settings')
      .eq('id', owner.branchId)
      .single();
    await admin
      .from('branches')
      .update({ settings: { ...(branch!.settings as object), online_booking: false } })
      .eq('id', owner.branchId);
    const page = await (
      await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: 'en-US',
        timezoneId: 'Asia/Dubai',
      })
    ).newPage();
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.reload();

    await page.goto('/');
    await shot(page, id(page, 'home-setup'), `${dir}/home-getting-started-390`);
    await page.goto('/help/booking-page');
    await shot(page, id(page, 'help-in-your-salon'), `${dir}/article-in-your-salon-390`);
    await page.goto('/console');
    await id(page, 'console-tab-support').click();
    await shot(page, id(page, 'console-ai-today'), `${dir}/console-ai-today-390`);
    await shot(page, id(page, 'console-help-misses'), `${dir}/console-help-misses-390`);
  });
}
