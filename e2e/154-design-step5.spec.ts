/**
 * The new look, step 5 (owner, 29 Dec 2026): Cash Closing with the expected cash first and the count under it, and the month's sales by
 * week in Reports. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { createOwner, createStaff, sellCustom } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d5-${name}.png` });
const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

test('closing and the month in seven languages; cash taken out is behind its line', async ({ page, mode }) => {
  test.setTimeout(240_000);
  const owner = await createOwner(mode, { openingCash: 20_000 });
  await sellCustom(owner.client, owner, { cash: 3000 });
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
    await open(page, '/cash-closing', lang);
    await expect(id(page, 'closing-expected')).toContainText('230.00');
    expect(await tooWide(page), `closing ${lang}`).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `closing-${mode}-phone-${lang}`);
    await open(page, '/reports?type=monthly', lang);
    await expect(id(page, 'report-kpi-sales-value')).toContainText('30.00');
    expect(await tooWide(page), `reports ${lang}`).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `reports-${mode}-phone-${lang}`);
  }
  await open(page, '/cash-closing');
  await id(page, 'closing-counted').fill('225');
  await expect(id(page, 'closing-variance')).toContainText('5.00');
  await expect(id(page, 'closing-taken-out')).toHaveCount(0);
  await id(page, 'closing-take-out').click();
  await expect(id(page, 'closing-taken-out')).toBeVisible();
  if (shots) {
    await id(page, 'closing-approve').scrollIntoViewIfNeeded();
    await shoot(page, `closing-count-${mode}-phone`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, '/cash-closing');
    await shoot(page, `closing-${mode}-computer`);
    await open(page, '/reports?type=monthly');
    await shoot(page, `reports-${mode}-computer`);
  }
});

test('the front desk takes nothing out: no such line', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  const desk = await createStaff(owner, 'cashier');
  await page.setViewportSize(PHONE);
  await staffOn(page, mode, owner.code, desk.username, desk.password);
  await open(page, '/cash-closing');
  await expect(id(page, 'closing-counted')).toBeVisible();
  await expect(id(page, 'closing-take-out')).toHaveCount(0);
});
