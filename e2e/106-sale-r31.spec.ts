/**
 * Quick Sale and the sale's page in Release 3.1 (brief part E, H 27–31): the "Packages & Memberships" tab; a new
 * membership's joining fee on its own line and in the total; "Sold By", no tip, for packages and memberships only; the
 * note under the total by payment method; a phone needed before a package or membership is sold; Sell Gift Card opens
 * Custom Item on the gift card; the customer's number and the named discount on the sale's page; Give Back Points Used
 * on a refund.
 */
import { admin, createOwner, latestSale, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { expectMoney, id, ownerOn } from './support/ui';

const no = (n: number) => `C-${String(n).padStart(4, '0')}`;

async function newCustomer(owner: Owner, name: string, phone: string | null) {
  const { data, error } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name, phone })
    .select('id, number')
    .single();
  if (error) throw error;
  return data as { id: string; number: number };
}

/** A 10% off membership on every service: AED 150 a month, AED 50 to join. */
async function newMembership(owner: Owner, name: string) {
  const { error } = await admin.from('memberships').insert({
    business_id: owner.businessId,
    name,
    monthly_price_minor: 15_000,
    joining_fee_minor: 5_000,
    benefit: 'percent_off',
    percent_bps: 1000,
    all_services: true,
    terms: 'Pay by the 1st of each month.',
  });
  if (error) throw error;
}

test('a membership from the Packages & Memberships tab: joining fee, Sold By, no tip, the note by payment, the phone', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const tag = uid().slice(-4);
  const plan = `Gold ${tag}`;
  await newMembership(owner, plan);
  const noPhone = await newCustomer(owner, `Sara ${tag}`, null);
  const customer = await newCustomer(owner, `Noor ${tag}`, '+971 50 222 3344');
  await ownerOn(page, mode, owner.email, owner.password);

  // The tab, its tile with the joining fee; in the basket, the fee on a line of its own and in the total.
  await page.goto('/sale');
  await id(page, 'sale-tab-prepaid').click();
  await expect(id(page, 'sale-prepaid')).toContainText('Joining Fee');
  await id(page, `sell-membership-${plan}`).click();
  await expectMoney(page, 'basket-total', 20_000);
  await id(page, 'checkout').click();
  await expect(id(page, `joining-fee-${plan}`)).toContainText('Joining Fee');
  await expectMoney(page, 'checkout-due', 20_000);
  await expect(id(page, 'checkout-staff-label')).toHaveText('Sold By');
  await expect(id(page, 'add-discount')).toBeVisible();
  await expect(id(page, 'add-tip')).toHaveCount(0);
  // Only packages or memberships: a customer is needed, so no Guest Name.
  await expect(id(page, 'guest-name')).toHaveCount(0);

  // Without a phone: said before saving, with Edit Customer; Save stays off.
  await id(page, 'customer-search').fill(`Sara ${tag}`);
  await id(page, `customer-result-Sara ${tag}`).click();
  await expect(id(page, 'phone-required')).toContainText('Add a phone number first');
  await expect(id(page, 'save-sale')).toBeDisabled();
  await id(page, 'phone-required-edit').click();
  await expect(page).toHaveURL(new RegExp(`/customers/form\\?id=${noPhone.id}`));

  // From the customer's page link: the tab opens with her picked. Cash moves expected cash; card doesn't.
  await page.goto(
    `/sale?customer=${customer.id}&customerName=${encodeURIComponent(`Noor ${tag}`)}&sell=membership`,
  );
  await id(page, `sell-membership-${plan}`).click();
  await id(page, 'checkout').click();
  await expect(id(page, 'picked-customer')).toContainText(`Noor ${tag}`);
  await expect(id(page, 'checkout-note')).toContainText('updates expected cash');
  await id(page, 'pay-card').click();
  await expect(id(page, 'checkout-note')).toContainText("Expected cash doesn't change.");
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  // create_sale added the fee itself; the payment the app sent covered it.
  const sale = await latestSale(owner.branchId);
  expect(sale.total_minor).toBe(20_000);
  expect(sale.sale_payments).toEqual([{ method: 'card', amount_minor: 20_000 }]);
  const { data: lines } = await admin
    .from('sale_lines')
    .select('kind, unit_price_minor')
    .eq('sale_id', sale.id);
  expect(lines).toEqual(expect.arrayContaining([{ kind: 'joining_fee', unit_price_minor: 5_000 }]));

  // The sale's page: the customer with her number, the fee named.
  await page.goto(`/sales/${sale.id}`);
  await expect(page.getByText(`Noor ${tag} · ${no(customer.number)}`)).toBeVisible();
  await expect(id(page, 'sale-line-benefit').first()).toHaveText('Joining Fee');
});

test('Sell Gift Card opens Custom Item on the gift card', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/sale?item=gift_card');
  await expect(id(page, 'custom-price')).toBeVisible();
  await expect(id(page, 'custom-name')).toHaveCount(0);
  await expect(id(page, 'custom-kind-gift_card')).toHaveAttribute('aria-selected', 'true');
});

test('points used: the discount named on the sale’s page, and given back with a refund when switched on', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const tag = uid().slice(-4);
  const customer = await newCustomer(owner, `Huda ${tag}`, '+971 50 333 4455');
  // Points: 100 points = AED 10 off; she has 200.
  await admin.from('loyalty_settings').upsert({
    business_id: owner.businessId,
    points_on: true,
    points_reward_points: 100,
    points_reward_minor: 1000,
    points_min: 100,
  });
  const { error } = await admin.from('loyalty_entries').insert({
    business_id: owner.businessId,
    customer_id: customer.id,
    kind: 'points',
    reason: 'added',
    delta: 200,
    business_date: new Date().toISOString().slice(0, 10),
    note: 'E2E',
  });
  if (error) throw error;
  await ownerOn(page, mode, owner.email, owner.password);

  await page.goto('/sale');
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'customer-search').fill(`Huda ${tag}`);
  await id(page, `customer-result-Huda ${tag}`).click();
  await id(page, 'points-use-add').click();
  await expectMoney(page, 'checkout-due', svc.price - 1000);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = await latestSale(owner.branchId);

  await page.goto(`/sales/${sale.id}`);
  await expect(id(page, 'sale-discount-points')).toBeVisible();
  await expect(page.getByText('Points Reward (100 points)')).toBeVisible();

  // Refund all of it: Give Back Points Used (100), off until switched on.
  await id(page, 'sale-refund').click();
  await expect(id(page, 'refund-give-back')).toBeVisible();
  await expect(page.getByText('Give Back Points Used (100)')).toBeVisible();
  await expect(page.getByText('This sale used 100 points.')).toBeVisible();
});
