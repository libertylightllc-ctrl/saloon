/**
 * The new look, step 6 (owner, 29 Dec 2026): the Staff page says who is here now, and the team's other pages are tiles under the list.
 * With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn, text } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d6-${name}.png` });

async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

test('who is here now, the tiles, and the page in seven languages', async ({ page, mode, device }) => {
  test.setTimeout(240_000);
  const owner = await createOwner(mode);
  const one = await createStaff(owner, 'staff', { name: 'Lina Haddad' });
  await createStaff(owner, 'staff', { name: 'Marie Cruz' });
  // One sale by Lina: her row says so, for the owner.
  const { data: lina } = await admin.from('employees').select('id').eq('member_id', one.memberId).single().throwOnError();
  const { data: service } = await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single().throwOnError();
  const sold = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      lines: [{ kind: 'service', service_id: service!.id, qty: 1, employee_id: lina!.id }],
      payments: [{ method: 'cash', amount_minor: service!.price_minor }],
    },
  });
  expect(sold.error).toBeNull();
  const phone = await device();
  await staffOn(phone, mode, owner.code, one.username, one.password);
  await id(phone, 'clock-in').click();
  await expect(id(phone, 'clock-out')).toBeVisible();

  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  await open(page, '/staff');
  await expect(id(page, 'staff-in-value')).toHaveText('1');
  await expect(id(page, 'staff-Lina Haddad')).toContainText('in since');
  await expect(id(page, 'staff-Lina Haddad')).toContainText('On Shift');
  await expect(id(page, 'staff-Marie Cruz')).not.toContainText('in since');
  await expect(id(page, 'staff-Lina Haddad')).toContainText(/Sales Today: .*[1-9]/);
  await expect(id(page, 'staff-Marie Cruz')).toContainText(/Sales Today: .*0\.00/);
  // The amount has its name, and the short card leaves the login to the person's own page.
  await expect(id(page, 'staff-pay-Lina Haddad')).toContainText('Base Salary');
  await expect(id(page, 'staff-Lina Haddad')).not.toContainText('Login');
  expect((await id(page, 'staff-Lina Haddad').boundingBox())!.height).toBeLessThanOrEqual(140);
  await id(page, 'staff-Lina Haddad').click();
  await expect(text(page, `Login: ${one.username}`)).toBeVisible();
  await open(page, '/staff');
  // The four numbers are the whole team.
  const n = async (key: string) => Number(await id(page, `staff-${key}-value`).textContent());
  expect((await n('in')) + (await n('break')) + (await n('off')) + (await n('others'))).toBe(2);
  // Every page that had a button here, and Leave and Commission from the drawing.
  for (const key of ['attendance', 'leave', 'payroll', 'commission', 'logins']) await expect(id(page, `staff-${key}`)).toHaveCount(1);
  await expect(id(page, 'team-salon-code')).toHaveText(owner.code);
  await expect(id(page, 'salon-code-share')).toBeVisible();

  for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
    await open(page, '/staff', lang);
    await expect(id(page, 'staff-in-value')).toHaveText('1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), lang).toBeLessThanOrEqual(0);
    // The four words are whole, each on one line.
    for (const k of ['in', 'break', 'off', 'others']) expect(await id(page, `staff-${k}-label`).evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).textOverflow !== 'ellipsis' && e.getBoundingClientRect().height < 30), `${lang} ${k}`).toBe(true);
    if (shots) await shoot(page, `staff-${mode}-phone-${lang}`);
  }
  if (shots) {
    await open(page, '/staff');
    await id(page, 'salon-code-share').scrollIntoViewIfNeeded();
    await shoot(page, `staff-end-${mode}-phone`);
    await page.setViewportSize({ width: 1280, height: 860 });
    await open(page, '/staff');
    await shoot(page, `staff-${mode}-computer`);
  }
});

test('a manager sees who is here, and no pay', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const manager = await createStaff(owner, 'cashier');
  expect((await owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' })).error).toBeNull();
  await createStaff(owner, 'staff', { name: 'Marie Cruz' });
  await staffOn(page, mode, owner.code, manager.username, manager.password);
  await open(page, '/staff');
  await expect(id(page, 'staff-Marie Cruz')).toBeVisible();
  await expect(id(page, 'staff-salaries')).toHaveCount(0);
  await expect(page.locator('[data-testid^="staff-salary-"]')).toHaveCount(0);
  await expect(id(page, 'staff-payroll')).toHaveCount(0);
});
