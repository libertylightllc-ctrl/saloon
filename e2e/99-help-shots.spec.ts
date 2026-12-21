/**
 * Review screenshots for Help A to Z part 2 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). A made-up salon on a test database, at 390 px and 320 px, both looks, in English, Arabic,
 * Urdu, Spanish and Portuguese. Pictures go to e2e-results/help/<look>/<lang>/<picture>-<size>.jpg.
 * The articles are English for now (the other languages come in part 3); the app's own words are translated.
 */
import type { Locator, Page } from '@playwright/test';

import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 1_800_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
const LANGS = ['en', 'ar', 'ur', 'es', 'pt'] as const;
const OUT = 'e2e-results/help';
/** E2E_SHOTS_ONLY=desk takes only the login types page and the front desk's pictures. */
const DESK_ONLY = process.env.E2E_SHOTS_ONLY === 'desk';

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]'))
    .toHaveCount(0, { timeout: 15_000 })
    .catch(() => undefined);
  await page.waitForTimeout(700);
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute(
    'dir',
    lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr',
  );
}

async function shot(page: Page, target: Locator, dir: string, file: string) {
  await expect(target).toBeVisible({ timeout: 30_000 });
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await target.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 76 });
}

/** Each size in turn: `open` brings the screen up, `take` takes its pictures. */
async function atSizes(
  page: Page,
  open: () => Promise<unknown>,
  take: (size: string) => Promise<void>,
) {
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await open();
    await take(size.name);
  }
}

for (const lang of LANGS) {
  test(`Help, ${lang}`, async ({ browser, mode }) => {
    const dir = `${OUT}/${mode}/${lang}`;
    const owner = await createOwner(mode, { openingCash: 50_000 });
    const desk = await createStaff(owner, 'cashier', { name: 'Front Desk' });
    const { data: branch } = await admin
      .from('branches')
      .select('settings')
      .eq('id', owner.branchId)
      .single();
    await admin
      .from('branches')
      .update({
        settings: {
          ...(branch!.settings as object),
          tax_confirmed: true,
          opening_cash_set: true,
          opening_stock_set: true,
        },
      })
      .eq('id', owner.branchId);
    const options = {
      viewport: { width: 390, height: 844 },
      locale: 'en-US',
      timezoneId: 'Asia/Dubai',
      reducedMotion: 'reduce' as const,
    };
    const page = await (await browser.newContext(options)).newPage();
    await ownerOn(page, mode, owner.email, owner.password);
    await setLanguage(page, lang);

    if (!DESK_ONLY) {
      // The "?" in the header of Home and of an inner screen.
      await atSizes(
        page,
        () => page.goto('/'),
        (s) => shot(page, id(page, 'header-help').first(), dir, `home-${s}`),
      );
      await atSizes(
        page,
        () => page.goto('/services'),
        (s) => shot(page, id(page, 'header-help').first(), dir, `services-${s}`),
      );
      // The Help list, its search, and the "?" from the Sale screen.
      await atSizes(
        page,
        () => page.goto('/help'),
        (s) => shot(page, id(page, 'help-search'), dir, `help-${s}`),
      );
      await atSizes(
        page,
        async () => {
          await page.goto('/help');
          await id(page, 'help-search').fill('package');
        },
        (s) => shot(page, id(page, 'help-found-sell-package'), dir, `search-${s}`),
      );
      await atSizes(
        page,
        async () => {
          await page.goto('/sale');
          await id(page, 'header-help').first().click();
        },
        (s) =>
          shot(page, page.getByTestId(/^help-(here|sell|take)/).first(), dir, `from-sale-${s}`),
      );
      // One article: its top, then its steps and Take Me There.
      await atSizes(
        page,
        () => page.goto('/help/sell-package'),
        async (s) => {
          await shot(page, id(page, 'help-short'), dir, `article-${s}`);
          await shot(page, id(page, 'help-take-me-there'), dir, `article-steps-${s}`);
        },
      );
      await atSizes(
        page,
        () => page.goto('/help/google-review'),
        (s) => shot(page, id(page, 'help-short'), dir, `google-review-${s}`),
      );
    }
    // What each login type can do: the front desk's tab and its line about refunds.
    await atSizes(
      page,
      async () => {
        await page.goto('/staff/logins');
        await page.getByRole('tab').nth(2).click();
      },
      (s) => shot(page, page.getByRole('tab').nth(2), dir, `logins-${s}`),
    );

    // The front desk: the refund article (they can, with a PIN) and payroll (they can't).
    const deskPage = await (await browser.newContext(options)).newPage();
    await staffOn(deskPage, mode, owner.code, desk.username, desk.password);
    await setLanguage(deskPage, lang);
    await atSizes(
      deskPage,
      () => deskPage.goto('/help/refund'),
      (s) => shot(deskPage, id(deskPage, 'help-who'), dir, `desk-refund-${s}`),
    );
    await atSizes(
      deskPage,
      () => deskPage.goto('/help/payroll'),
      (s) => shot(deskPage, id(deskPage, 'help-who'), dir, `desk-payroll-${s}`),
    );
  });
}
