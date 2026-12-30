/**
 * The new look, step 5 (owner, 29 Dec 2026): Cash Closing with the expected cash first and the count under it, and the month's sales by
 * week in Reports. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, sellCustom } from './support/api';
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

test('Reports: the month beside last month first, then the summary and Approvals; no close yet has a grey dot', async ({ page, mode }) => {
  test.setTimeout(180_000);
  const owner = await createOwner(mode, { openingCash: 20_000 });
  const today = dubaiDate();
  const before = new Date(`${today.slice(0, 7)}-15T12:00:00Z`);
  before.setUTCMonth(before.getUTCMonth() - 1);
  const lastMonth = before.toISOString().slice(0, 7);
  // Two sales on the 1st of last month, always one of "the same days"; this month's on the days there have been so far.
  for (const cash of [40_000, 25_000]) {
    const sold = await sellCustom(owner.client, owner, { cash });
    expect((await admin.from('sales').update({ business_date: `${lastMonth}-01` }).eq('id', sold.sale_id)).error).toBeNull();
  }
  for (const [day, cash] of [['03', 21_000], ['10', 18_500], ['17', 24_000], ['24', 9_500], [today.slice(8), 6_000]] as const) {
    const sold = await sellCustom(owner.client, owner, { cash });
    if (day < today.slice(8)) expect((await admin.from('sales').update({ business_date: `${today.slice(0, 7)}-${day}` }).eq('id', sold.sale_id)).error).toBeNull();
  }
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  for (const lang of ['en', 'ar']) {
    await open(page, '/reports?type=monthly', lang);
    // AED 790.00 against AED 650.00.
    await expect(id(page, 'report-against-last-month')).toContainText('140.00');
    const top = async (name: string) => (await id(page, name).boundingBox())!.y;
    const order = [await top('report-kpi-sales'), await top('report-control'), await top('reports-approvals'), await top('report-table')];
    expect([...order].sort((a, b) => a - b), lang).toEqual(order);
    await expect(id(page, 'report-control-quiet')).toHaveCount(1);
    await expect(id(page, 'report-control-quiet')).not.toHaveCSS('background-color', 'rgb(11, 107, 94)');
    expect(await tooWide(page), lang).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `reports-compared-${mode}-phone-${lang}`);
  }
  if (shots) {
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, '/reports?type=monthly');
    await shoot(page, `reports-compared-${mode}-computer`);
  }
});
