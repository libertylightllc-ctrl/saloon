/** Paid plans: a new salon is set up but locked until the platform owner records a payment; it opens at once. */
import { createOwner, createStaff, makePlatformAdmin } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { consoleTab, id, ownerOn, snap, staffOn, tab, text } from './support/ui';

test('owner asks for the plan; the platform owner records the payment; the salon opens', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { plan: false });
  const cashier = await createStaff(owner, 'cashier');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);

  // No plan: Home says so, and new work is refused with a clear message.
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'plan-banner')).toContainText('Switch On Your Plan');
  await expect(id(page, 'plan-banner')).toContainText('AED 50.00');
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, `pick-service-${SERVICE[mode].name}`).click();
  await id(page, 'appointment-submit').click();
  await expect(text(page, /free time has ended/)).toBeVisible();

  // The cashier sees why.
  const till = await device();
  await staffOn(till, mode, owner.code, cashier.username, cashier.password);
  await expect(id(till, 'plan-banner')).toContainText('Ask the owner');
  await tab(till, 'more');
  await expect(id(till, 'more-plan')).toHaveCount(0);

  // The owner asks for 6 months (10% off).
  await page.goto('/plan');
  await expect(id(page, 'plan-status')).toContainText('Not Active');
  await id(page, 'plan-months-6').click();
  await expect(id(page, 'plan-total')).toContainText('AED 270.00');
  await id(page, 'plan-note').fill('Paying by bank transfer');
  await id(page, 'plan-request').click();
  await expect(id(page, 'plan-requested')).toContainText('Request sent, we’ll be in touch');
  await expect(id(page, 'plan-requested')).toContainText('6 month');
  // One request at a time: while it waits there is nothing to send again.
  await expect(id(page, 'plan-request')).toHaveCount(0);
  await snap(page, 'plan', mode);

  // The platform owner sees the request and records the payment.
  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);
  await tab(office, 'more');
  await id(office, 'more-admin').click();
  await consoleTab(office, 'salons');
  // The list draws 50 salons at a time; search finds this one wherever it is.
  await id(office, 'console-salon-search').fill(owner.code);
  await expect(id(office, `admin-salon-${owner.code}`)).toContainText('Paying by bank transfer');
  await id(office, `admin-salon-${owner.code}`).click();
  // 6 months at 10% off: AED 50 × 5.4.
  await expect(id(office, 'admin-amount')).toHaveValue('');
  await expect(id(office, 'admin-list-price')).toContainText('270.00');
  await expect(id(office, 'admin-activate')).toBeDisabled();
  await id(office, 'admin-use-price').click();
  await expect(id(office, 'admin-amount')).toHaveValue('270.00');
  await id(office, 'admin-note').fill('Bank transfer ref 4411');
  await id(office, 'admin-activate').click();
  await expect(id(office, `admin-salon-${owner.code}`)).toContainText('Paid Until');
  await snap(office, 'admin-salons', mode);

  // The salon opens on every phone without a reload.
  await expect(id(page, 'plan-status')).toContainText('Active');
  await expect(id(till, 'plan-banner')).toHaveCount(0);
  await page.goto('/queue');
  await id(page, 'queue-new').click();
  await id(page, `pick-service-${SERVICE[mode].name}`).click();
  await id(page, 'appointment-submit').click();
  await expect(text(page, /free time has ended/)).toHaveCount(0);

  // Only the platform owner has the admin screen.
  await tab(page, 'more');
  await expect(id(page, 'more-admin')).toHaveCount(0);
});
