/**
 * The new look, step 4 (owner, 29 Dec 2026): forms with a large amount, big choices, "Today, Yesterday, Other Day" and a circle for
 * each person. With E2E_SHOTS=1 it keeps pictures of the forms for the owner.
 */
import type { Page } from '@playwright/test';

import { createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const FORMS = {
  expense: '/expenses/new',
  bill: '/purchases/new',
  booking: '/appointment/new?kind=booking',
  waitlist: '/waitlist/add',
  service: '/services/form',
  item: '/inventory/form',
  customer: '/customers/form',
  staff: '/staff/form',
};
const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d4-${name}.png` });
const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

test('an expense: six choices and All, the chosen one stays in view, yesterday with one tap, the amount on Save', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  await open(page, FORMS.expense);
  await expect(idStarts(page, 'expense-category-')).toHaveCount(6);
  await expect(id(page, 'expense-category-new')).toHaveCount(0);
  await id(page, 'expense-categories-all').click();
  await expect(id(page, 'expense-category-new')).toBeVisible();
  await expect(id(page, 'expense-category-other')).toBeVisible();
  await id(page, 'expense-category-tea_food').click();
  await id(page, 'expense-amount').fill('45');
  await expect(id(page, 'expense-save')).toContainText('45.00');
  await expect(idStarts(page, 'date-')).toHaveCount(0);
  await id(page, 'expense-day-other').click();
  await expect(idStarts(page, 'date-')).toHaveCount(14);
  await id(page, 'expense-day-yesterday').click();
  await expect(idStarts(page, 'date-')).toHaveCount(0);
  if (shots) await shoot(page, `expense-filled-${mode}`);
  await id(page, 'expense-save').click();
  await expect(idStarts(page, 'expense-tea_food').first()).toBeVisible();
});

for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
  test(`the forms fit a phone: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(240_000);
    const owner = await createOwner(mode);
    await createStaff(owner, 'staff', { name: 'Maximiliana Longname-Rodrigues' });
    await page.setViewportSize(PHONE);
    await ownerOn(page, mode, owner.email, owner.password);
    for (const [name, path] of Object.entries(FORMS)) {
      await open(page, path, lang);
      expect(await tooWide(page), `${name} ${lang}`).toBeLessThanOrEqual(0);
      if (shots) await shoot(page, `${name}-${mode}-phone-${lang}`);
    }
    if (shots && lang === 'en') {
      await page.setViewportSize({ width: 1280, height: 860 });
      for (const name of ['expense', 'booking', 'service'] as const) {
        await open(page, FORMS[name]);
        await shoot(page, `${name}-${mode}-computer`);
      }
    }
  });
}
