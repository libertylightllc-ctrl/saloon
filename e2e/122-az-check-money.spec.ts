/**
 * The A–Z check of 25 Dec 2026, points 1 to 4: a tip always has a name and means the same in Reports and Accounting; an
 * empty drawer and a big difference are counted again and confirmed, and only the owner approves them; days without cash
 * need no closing. (Payroll, point 2, is in 70-owners-app-check.)
 */
import { admin, createOwner, createStaff, dubaiDate, employeeOf, latestSale, sellCustom, staffEmail, userClient } from './support/api';
import { countDay, shortDay, soldOn } from './support/azCheck';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { expectMoney, extra, id, ownerOn, staffOn, tab, text } from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });

test('a tip: the person who did the service is filled in, one tap changes it, and the sale says whose it is', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  await createStaff(owner, 'staff', { name: 'Omar' });
  const lina = await createStaff(owner, 'staff', { name: 'Lina' });
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'sale');
  await id(page, `tile-${SERVICE[mode].name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'checkout-staff-Omar').click();
  await expect(id(page, 'tip-person')).toHaveCount(0); // no tip yet
  await (await extra(page, 'tip')).fill('15');
  await expect(id(page, 'tip-person-Omar')).toHaveAttribute('aria-pressed', 'true');
  await id(page, 'tip-person-Lina').click();
  await expect(id(page, 'tip-person-Lina')).toHaveAttribute('aria-pressed', 'true');
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = await latestSale(owner.branchId);
  const { data } = await admin.from('sales').select('tip_employee_id').eq('id', sale.id).single();
  expect(data!.tip_employee_id).toBe(await employeeOf(lina.memberId));
  await page.goto(`/sales/${sale.id}`);
  await expect(id(page, 'sale-tip-people')).toHaveText(/Lina AED\s15\.00$/, { timeout: 30_000 });
});

test('a tip nobody was chosen for: the owner gives it to someone; Reports and Accounting say the same', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { openingCash: 50_000 });
  const cashier = await createStaff(owner, 'cashier');
  const omar = await createStaff(owner, 'staff', { name: 'Omar' });
  const omarId = await employeeOf(omar.memberId);
  const linaId = await employeeOf((await createStaff(owner, 'staff', { name: 'Lina' })).memberId);
  // An app opened before the update sends no name, and nobody did the service.
  await sellCustom(owner.client, owner, { cash: 6_500, tip: 1_500 });
  const named = await sellCustom(owner.client, owner, { card: 12_000, tip: 2_000, employeeId: omarId });
  const refund = await owner.client.rpc('refund_sale', {
    p: { sale_id: named.sale_id, amount_minor: 12_000, method: 'card', refund_tip: true, reason: 'Guest was unhappy', idempotency_key: crypto.randomUUID() },
  });
  expect(refund.error).toBeNull();
  const before = await latestUnnamed(owner.branchId);

  // The front desk sees it, without a button.
  const desk = await device();
  await staffOn(desk, mode, owner.code, cashier.username, cashier.password);
  await desk.goto('/cash-closing');
  await expect(id(desk, 'unnamed-tips')).toContainText('AED 15.00', { timeout: 30_000 });
  await expect(id(desk, 'unnamed-tips').getByRole('button')).toHaveCount(0);

  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/accounts');
  await expect(id(page, 'tips-unnamed')).toContainText('AED 15.00', { timeout: 30_000 });
  await expectMoney(page, 'tips-owed', 1_500);
  await expectMoney(page, 'tips-collected', 3_500);
  await expectMoney(page, 'tips-refunded', -2_000);
  await expect(id(page, 'tips-account')).toContainText('All Branches');
  await page.goto('/reports');
  await expect(id(page, 'report-kpi-tips')).toContainText('Tips Collected', { timeout: 30_000 });
  await expectMoney(page, 'report-kpi-tips-value', 3_500);
  await expect(id(page, 'report-kpi-tips')).toContainText('20.00');
  await expect(id(page, 'report-kpi-tips')).toContainText('This Branch');

  await page.goto('/cash-closing');
  await id(page, 'unnamed-tips').getByRole('button').click();
  await id(page, 'name-tip-Omar').click();
  await id(page, 'name-tip-save').click();
  await expect(id(page, 'unnamed-tips')).toHaveCount(0);
  await expect(id(page, 'tips-Omar')).toContainText('AED 15.00');
  // Only whose tip it is was written; the sale's amounts are as they were.
  const { data: after } = await admin.from('sales').select('*').eq('id', before.id).single();
  expect(after).toEqual({ ...before, tip_employee_id: omarId, tip_given_at: expect.any(String) });
  await page.goto('/accounts');
  await expectMoney(page, 'tips-owed', 1_500, 30_000);
  await expect(id(page, 'tips-unnamed')).toHaveCount(0);

  // Until it is paid out the owner can move it (26 Dec 2026).
  await page.goto(`/sales/${before.id}`);
  await id(page, 'sale-change-tip').click();
  await expect(id(page, 'name-tip-now')).toContainText('Omar');
  await id(page, 'name-tip-Lina').click();
  await id(page, 'name-tip-save').click();
  await expect(id(page, 'sale-tip-people')).toHaveText(/Lina AED\s15\.00$/, { timeout: 30_000 });
  const paid = await owner.client.rpc('pay_tips', { p: { branch_id: owner.branchId, employee_id: linaId, amount_minor: 1_500 } });
  expect(paid.error).toBeNull();
  await id(page, 'sale-change-tip').click();
  await id(page, 'name-tip-Omar').click();
  await id(page, 'name-tip-save').click();
  await expect(id(page, 'name-tip')).toContainText('already paid out');
});

async function latestUnnamed(branchId: string) {
  const { data, error } = await admin.from('sales').select('*').eq('branch_id', branchId).is('tip_employee_id', null).is('employee_id', null).single();
  if (error) throw error;
  return data as Record<string, unknown> & { id: string };
}

test('an empty drawer with cash expected: asked, counted again, confirmed with words; only the owner approves', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  const cashier = await createStaff(owner, 'cashier', { name: 'Mona Manager' });
  const desk = await createStaff(owner, 'cashier');
  expect((await owner.client.rpc('set_login_type', { p_member: cashier.memberId, p_role: 'manager' })).error).toBeNull();
  await sellCustom(owner.client, owner, { cash: 13_000 });

  // The front desk counts blind: the app asks, without the amount.
  await staffOn(page, mode, owner.code, desk.username, desk.password);
  await page.goto('/cash-closing');
  await id(page, 'closing-counted').fill('0');
  await id(page, 'closing-reason').fill('Cash was taken to the bank');
  await id(page, 'closing-confirm').click();
  await id(page, 'closing-submit').click();
  await expect(id(page, 'closing-check-empty')).toContainText('there should be cash in the drawer');
  await expect(id(page, 'closing-check-empty')).not.toContainText('330');
  await id(page, 'closing-check-empty-yes').click();
  await expect(id(page, 'closing-check-again')).toBeVisible();
  await id(page, 'closing-second-count').fill('0');
  await id(page, 'closing-check-next').click();
  await expect(text(page, 'Sent for approval')).toBeVisible();

  // A manager sees it waits for the owner; the server refuses a manager too.
  const today = dubaiDate();
  const manager = await device();
  await staffOn(manager, mode, owner.code, cashier.username, cashier.password);
  await expect(id(manager, `attention-close-${today}`)).toHaveCount(0);
  await manager.goto(`/cash-closing/${today}`);
  await expect(id(manager, 'closing-owner-only')).toBeVisible({ timeout: 30_000 });
  await expect(id(manager, 'closing-approve')).toHaveCount(0);
  const asManager = await userClient(staffEmail(owner.code, cashier.username), cashier.password);
  const { data: close } = await admin.from('cash_closings').select('id').eq('branch_id', owner.branchId).single();
  expect((await asManager.rpc('approve_cash_closing', { p_id: close!.id })).error?.message).toBe('owner_must_approve');

  const phone = await device();
  await ownerOn(phone, mode, owner.email, owner.password);
  await id(phone, `attention-close-${today}-action`).click();
  await expect(id(phone, 'closing-variance')).toContainText('330.00');
  await id(phone, 'closing-approve').click();
  await expect(text(phone, 'Day closed and locked')).toBeVisible();
});

test('the owner counts far off: the second count differs, a third agrees, and both are kept', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  await sellCustom(owner.client, owner, { cash: 13_000 });
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/cash-closing');
  await id(page, 'closing-counted').fill('150');
  await id(page, 'closing-reason').fill('180.00');
  await expect(text(page, 'Write it in words, not only numbers or signs.')).toBeVisible();
  await id(page, 'closing-reason').fill('Paid the cleaner');
  await id(page, 'closing-confirm').click();
  await id(page, 'closing-approve').click();
  await id(page, 'closing-second-count').fill('160');
  await id(page, 'closing-check-next').click();
  await expect(id(page, 'closing-check-again-text')).toContainText('AED 160.00');
  await id(page, 'closing-second-count').fill('160');
  await id(page, 'closing-check-next').click();
  await expect(id(page, 'closing-check-amount')).toHaveText(/AED\s170\.00 Is Missing/);
  await id(page, 'closing-check-send').click();
  await expect(text(page, 'Day closed and locked')).toBeVisible();
  const { data } = await admin.from('cash_closings').select('counted_cash_minor, first_count_minor, variance_minor, reason, status').eq('branch_id', owner.branchId).single();
  expect(data).toEqual({ counted_cash_minor: 16_000, first_count_minor: 15_000, variance_minor: -17_000, reason: 'Paid the cleaner', status: 'approved' });
  await expect(id(page, 'closing-first-count')).toContainText('150.00');
});

test('the owner sets the big difference in Controls', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/settings/controls');
  await expect(id(page, 'controls-cash-big')).toHaveValue('100.00', { timeout: 30_000 });
  await id(page, 'controls-cash-big').fill('40');
  await id(page, 'controls-save').click();
  await expect.poll(async () => ((await owner.client.rpc('branch_controls', { p_branch: owner.branchId })).data as { cash_big_minor: number }).cash_big_minor).toBe(4_000);
  await page.goto('/cash-closing');
  await id(page, 'closing-counted').fill('150');
  await id(page, 'closing-reason').fill('Paid the cleaner');
  await id(page, 'closing-confirm').click();
  await id(page, 'closing-approve').click();
  await expect(id(page, 'closing-check-again')).toBeVisible();
});

test('days without a closing: still open, no cash, or counted with a later day, the same everywhere', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  const missed = await soldOn(owner, 5, { cash: 3_000 });
  await countDay(owner, dubaiDate(-4));
  const noCash = await soldOn(owner, 3, { card: 32_000 });
  const open = await soldOn(owner, 2, { cash: 2_000 });

  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, `attention-unclosed-${open}`)).toBeVisible();
  for (const day of [missed, noCash]) await expect(id(page, `attention-unclosed-${day}`)).toHaveCount(0);
  await page.goto('/reports');
  const control = id(page, 'report-control');
  await expect(control).toContainText(`${shortDay(open)} not closed`, { timeout: 30_000 });
  await expect(control).toContainText(`${shortDay(noCash)}: no cash, nothing to count`);
  await expect(control).toContainText(/Card\sAED\s320\.00/);
  await expect(control).toContainText(`${shortDay(missed)}: counted with ${shortDay(dubaiDate(-4))}`);

  await page.goto('/cash-closing');
  await expect(id(page, `closing-day-${noCash}`)).toContainText('No cash: nothing to count', { timeout: 30_000 });
  await expect(id(page, `closing-day-${noCash}`)).not.toContainText('AED');
  await expect(id(page, `closing-day-${missed}`)).toContainText(`Counted with ${shortDay(dubaiDate(-4))}`);
  await expect(id(page, `closing-day-${open}`)).toContainText('Not Closed');
  // Nothing to fill in on a day without cash; the day still open can be counted.
  await id(page, `closing-day-${noCash}`).click();
  await expect(id(page, 'closing-day-note')).toContainText('No cash: nothing to count');
  await expect(id(page, 'closing-counted')).toHaveCount(0);
  await page.goto(`/cash-closing/${open}`);
  await expect(id(page, 'closing-counted')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'closing-day-note')).toHaveCount(0);
});
