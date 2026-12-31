/**
 * Packages, memberships and loyalty (Release 3, the owner, 17 Dec 2026), on the screens: the owner sets them up in
 * Settings; Quick Sale sells a package and uses a session of it on the same sale; the customer page shows what is left
 * and refunds the unused sessions at their exact share; a stamp card (one stamp added by hand) gives a free service, and
 * refunding the visit that earned a stamp says first that the stamp was already used; a membership visit used by
 * mistake is returned from the sale's page.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, latestSale, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { expectMoney, id, openMore, ownerOn, tab, text } from './support/ui';

async function newCustomer(owner: Owner, name: string) {
  const { data } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name, phone: '+971 50 765 4321' })
    .select('id')
    .single();
  return data!.id as string;
}

async function openSetting(page: Page, row: 'packages' | 'memberships' | 'loyalty') {
  await tab(page, 'more');
  await openMore(page, row);
}

/** Checkout with this customer picked. */
async function checkoutFor(page: Page, customer: string) {
  await id(page, 'checkout').click();
  await id(page, 'customer-search').fill(customer);
  await id(page, `customer-result-${customer}`).click();
  await expect(id(page, 'picked-customer')).toContainText(customer);
}

async function saveSale(page: Page) {
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
}

test('a package: set up, sold and used on the same sale, then the unused sessions refunded at their exact share', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const customer = `Layla ${uid().slice(-4)}`;
  const customerId = await newCustomer(owner, customer);
  const name = `Ten ${svc.name}s`;
  await ownerOn(page, mode, owner.email, owner.password);

  // Settings → Packages: 10 sessions of the service for AED 400 (Release 3.1: "+ New" in the header, the service
  // picker's tick gives 10 sessions).
  await openSetting(page, 'packages');
  await id(page, 'package-new').click();
  await id(page, 'package-name').fill(name);
  await id(page, `package-service-${svc.name}`).click();
  await id(page, 'package-price').fill('400');
  await id(page, 'package-save').click();
  await expect(id(page, `package-row-${name}`)).toContainText(`${svc.name} × 10`);

  // Quick Sale: the package (Release 3.1: on the "Packages & Memberships" tab), and today's service as its first
  // session ("From Package").
  await page.goto('/sale');
  await id(page, 'sale-tab-prepaid').click();
  await id(page, `sell-package-${name}`).click();
  await id(page, 'sale-tab-all').click();
  await id(page, `tile-${svc.name}-add`).click();
  await checkoutFor(page, customer);
  await id(page, `benefit-new-package-${svc.name}`).click();
  await expect(id(page, `benefit-off-${svc.name}`)).toContainText('From Package');
  await expectMoney(page, 'checkout-due', 40_000);
  await saveSale(page);
  await expect(id(page, 'sale-done-benefit').first()).toContainText('9 sessions left');
  await id(page, 'new-sale').click();
  const { data: bought } = await admin
    .from('customer_packages')
    .select('id, status, customer_package_items(used)')
    .eq('customer_id', customerId)
    .single();
  expect(bought).toMatchObject({ status: 'active', customer_package_items: [{ used: 1 }] });

  // The customer page: 9 left; refund them at exactly 9/10 of AED 400.
  await page.goto(`/customers/${customerId}`);
  await expect(id(page, `customer-package-${name}`)).toContainText('9 of 10 left');
  await id(page, 'package-refund').click();
  await expect(text(page, 'Refund 9 unused sessions: AED 360.00?')).toBeVisible();
  await id(page, 'prepaid-reason').fill('Moving away');
  await id(page, 'prepaid-refund-confirm').click();
  await expect(text(page, 'Refunded AED 360.00')).toBeVisible();
  await expect
    .poll(
      async () =>
        (await admin.from('customer_packages').select('status').eq('id', bought!.id).single()).data
          ?.status,
    )
    .toBe('refunded');
});

test('a stamp card gives a free service; a membership visit used by mistake is returned', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const customer = `Noor ${uid().slice(-4)}`;
  const customerId = await newCustomer(owner, customer);
  await ownerOn(page, mode, owner.email, owner.password);

  // Settings → Loyalty: a stamp card, 2 stamps for a free service.
  await openSetting(page, 'loyalty');
  await id(page, 'loyalty-kind-stamps').click();
  await id(page, 'loyalty-stamps-needed').fill('2');
  await id(page, `loyalty-stamp-service-${svc.name}`).click();
  await id(page, 'loyalty-save').click();
  await expect(text(page, 'Saved')).toBeVisible();

  // A paid visit earns a stamp; the owner adds one by hand, with a reason; the next visit is free.
  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await checkoutFor(page, customer);
  await expect(id(page, 'checkout-loyalty')).toContainText('0 of 2 Stamps');
  await saveSale(page);
  await id(page, 'new-sale').click();
  const paid = await latestSale(owner.branchId);
  await page.goto(`/customers/${customerId}`);
  await expect(id(page, 'customer-loyalty')).toContainText('1 of 2 Stamps');
  await id(page, 'stamps-add').click();
  await id(page, 'prepaid-loyalty-count').fill('1');
  await id(page, 'prepaid-reason').fill('Birthday gift');
  await id(page, 'prepaid-loyalty-save').click();
  await expect(id(page, 'customer-loyalty')).toContainText('2 of 2 Stamps');
  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await checkoutFor(page, customer);
  await id(page, `reward-${svc.name}`).click();
  await expectMoney(page, 'checkout-due', 0);
  await saveSale(page);
  // Nothing was paid, so no payment is named (it used to say "Paid by Deposit").
  await expect(id(page, 'sale-done-paid')).toHaveCount(0);
  await id(page, 'new-sale').click();
  const free = await latestSale(owner.branchId);
  expect(free.total_minor).toBe(0);

  // Refunding the paid visit would take back its stamp, already used on the free one: the refund screen says so before
  // approval (the owner, 17 Dec). Nothing is refunded here.
  await page.goto(`/sales/${paid.id}`);
  await id(page, 'sale-refund').click();
  await expect(id(page, 'refund-loyalty-warning')).toHaveText(
    'Stamps from this sale were already used: 1.',
  );
  await page.goto('/sale');

  // Settings → Memberships: 4 visits a month of the service.
  await openSetting(page, 'memberships');
  await id(page, 'membership-new').click();
  await id(page, 'membership-name').fill('Monthly Visits');
  await id(page, 'membership-price').fill('200');
  await id(page, `membership-service-${svc.name}`).click();
  await id(page, 'membership-save').click();
  await expect(id(page, 'membership-row-Monthly Visits')).toBeVisible();

  // Sold (from the "Packages & Memberships" tab), then a visit used with it.
  await page.goto('/sale');
  await id(page, 'sale-tab-prepaid').click();
  await id(page, 'sell-membership-Monthly Visits').click();
  await checkoutFor(page, customer);
  await saveSale(page);
  await id(page, 'new-sale').click();
  await id(page, 'sale-tab-all').click();
  await id(page, `tile-${svc.name}-add`).click();
  await checkoutFor(page, customer);
  await id(page, `benefit-membership-${svc.name}`).click();
  await expectMoney(page, 'checkout-due', 0);
  await saveSale(page);
  await expect(id(page, 'sale-done-paid')).toHaveCount(0);
  await id(page, 'new-sale').click();

  // The sale's page: Return Visit, with a reason.
  const visit = await latestSale(owner.branchId);
  await page.goto(`/sales/${visit.id}`);
  await id(page, `return-session-${svc.name}`).click();
  await id(page, 'return-reason').fill('Wrong customer');
  await id(page, 'return-confirm').click();
  await expect(text(page, 'Returned', true).first()).toBeVisible();
  const { data: line } = await admin
    .from('sale_lines')
    .select('returned_on, return_reason')
    .eq('sale_id', visit.id)
    .single();
  expect(line).toMatchObject({ return_reason: 'Wrong customer' });
  expect(line!.returned_on).not.toBeNull();
});
