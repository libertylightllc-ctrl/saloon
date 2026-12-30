import { createOwner, createStaff, latestSale } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn, snap, staffOn, tab } from './support/ui';

/** A new salon has nobody to pick yet (owner, 30 Dec 2026: Checkout said "Barber" over an empty space). */
test('without a team: Checkout, a walk-in and a booking offer Staff, and the sale works without it', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);

  for (const kind of ['walk_in', 'booking']) {
    await page.goto(`/appointment/new?kind=${kind}`);
    await expect(id(page, 'add-team')).toHaveText('Add Your Team');
    await snap(page, `no-team-${kind}`, mode);
  }

  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await expect(id(page, 'checkout-staff-label')).toBeVisible();
  await expect(id(page, 'add-team')).toBeVisible();
  await snap(page, 'no-team-checkout', mode);
  await id(page, 'add-team').click();
  await expect(page).toHaveURL(/\/staff$/);
  await expect(id(page, 'save-sale')).toBeHidden();

  // Without adding anybody, the sale is saved.
  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'pay-card').click();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  expect((await latestSale(owner.branchId)).total_minor).toBeGreaterThan(0);

  // With somebody in the team it is as before.
  await createStaff(owner, 'staff', { name: svc.staff });
  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await expect(id(page, `checkout-staff-${svc.staff}`)).toBeVisible();
  await expect(id(page, 'add-team')).toHaveCount(0);
});

test('without a team: the front desk sees no empty title and no way to Staff', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const desk = await createStaff(owner, 'cashier');
  await staffOn(page, mode, owner.code, desk.username, desk.password);
  await page.goto('/appointment/new?kind=walk_in');
  await expect(idStarts(page, 'pick-service-').first()).toBeVisible();
  await expect(id(page, 'add-team')).toHaveCount(0);
  await tab(page, 'sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await expect(id(page, 'save-sale')).toBeVisible();
  await expect(id(page, 'checkout-staff-label')).toHaveCount(0);
  await snap(page, 'no-team-front-desk', mode);
});
