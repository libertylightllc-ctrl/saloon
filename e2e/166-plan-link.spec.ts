/**
 * "Choose A Plan" in the emails before a plan ends (owner, 2 Jan 2027) opens saloqo.com/plan: signed out, the sign-in comes
 * first and Plan & Billing right after it; signed in, at once; staff land on Home. Phone and computer.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { field, id, ownerOn } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const picture = async (page: Page, name: string) => {
  if (!shots) return;
  await page.waitForTimeout(700);
  await page.screenshot({ path: `e2e-results/shots/pl-${name}.png` });
};
test.setTimeout(240_000);

test('the link in the email leads to Plan & Billing', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const cashier = await createStaff(owner, 'cashier');
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  await admin.from('subscriptions').update({ access_type: 'trial', paid_until: null, free_until: day(3) }).eq('business_id', owner.businessId).throwOnError();

  for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 900]] as const) {
    // A device that never saw Saloqo: no salon type, nobody signed in.
    const fresh = await device();
    await fresh.setViewportSize({ width, height });
    await fresh.goto('/plan');
    await expect(id(fresh, 'sign-in-submit')).toBeVisible({ timeout: 30_000 });
    await picture(fresh, `sign-in-${size}-${mode}`);
    await id(fresh, 'sign-in-as-owner').click();
    await field(fresh, 'email').fill(owner.email);
    await field(fresh, 'password').fill(owner.password);
    await id(fresh, 'sign-in-submit').click();
    await expect(id(fresh, 'plan-status-line')).toBeVisible({ timeout: 30_000 });
    await expect(fresh).toHaveURL(/\/plan$/);
    await picture(fresh, `plan-${size}-${mode}`);
    // Only once: Home stays Home.
    await fresh.goto('/');
    await expect(id(fresh, 'plan-trial')).toBeVisible({ timeout: 30_000 });
    await fresh.waitForTimeout(1500);
    expect(new URL(fresh.url()).pathname).toBe('/');
    await picture(fresh, `home-${size}-${mode}`);
  }

  // Google comes back to the bare address: the page is still known in this tab.
  const google = await device();
  await google.goto('/plan');
  await expect(id(google, 'sign-in-submit')).toBeVisible({ timeout: 30_000 });
  expect(await google.evaluate(() => Number(sessionStorage.getItem('sq.openPlan')) > 0)).toBe(true);

  // Signed in already: at once.
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-status-line')).toBeVisible({ timeout: 30_000 });

  // Staff who open it: their Home, and no page they may not see.
  const till = await device();
  await till.goto('/plan');
  await expect(id(till, 'sign-in-submit')).toBeVisible({ timeout: 30_000 });
  await id(till, 'sign-in-as-staff').click();
  await field(till, 'salonCode').fill(owner.code);
  await field(till, 'username').fill(cashier.username);
  await field(till, 'password').fill(cashier.password);
  await id(till, 'sign-in-submit').click();
  await expect(id(till, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await till.waitForTimeout(1500);
  expect(new URL(till.url()).pathname).not.toBe('/plan');
});
