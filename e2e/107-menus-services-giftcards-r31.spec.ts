/**
 * Release 3.1 (Arafath, 20 Dec 2026), parts A and F and the Gift Cards page:
 * - More and the computer sidebar have a "Customers & Loyalty" group after Business: Packages, Memberships, Loyalty
 *   (the owner) and Gift Cards (everyone who sells); Home shows the owner a one-time card until something is set up or
 *   Not Now, which closes it on that device for good.
 * - Services: the starter-services note and Got It ("Check Your Services" is then done), Earns Stamps on the form,
 *   Delete for a service never used, and Archive instead (then Restore from the Archived tab) for one that was sold.
 * - Gift Cards: Active / Used Up, each card's balance and uses with a link to the sale, search by code, name or phone,
 *   and Sell Gift Card opening Quick Sale's gift card item.
 */
import { admin, createOwner, createStaff, sellService, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { homeCard, id, ownerOn, staffOn, tab, text } from './support/ui';

const aed = (minor: number) => `AED ${(minor / 100).toFixed(2)}`;

async function newCustomer(owner: Owner, name: string, phone: string) {
  const { data, error } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name, phone })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/** A gift card sold for `amount` (cash), with its code. */
async function sellGiftCard(owner: Owner, amount: number, customerId?: string) {
  const { data, error } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      ...(customerId ? { customer_id: customerId } : {}),
      lines: [{ kind: 'gift_card', unit_price_minor: amount, qty: 1 }],
      payments: [{ method: 'cash', amount_minor: amount }],
    },
  });
  if (error) throw error;
  const { data: card, error: cardError } = await admin
    .from('gift_cards')
    .select('code')
    .eq('sale_id', (data as { sale_id: string }).sale_id)
    .single();
  if (cardError) throw cardError;
  return card.code as string;
}

/** The mode's service paid for in full with the gift card. */
async function payWithGiftCard(owner: Owner, serviceName: string, code: string) {
  const { data: svc } = await admin
    .from('services')
    .select('id, price_minor')
    .eq('business_id', owner.businessId)
    .eq('name', serviceName)
    .single();
  const { data, error } = await owner.client.rpc('create_sale', {
    p: {
      branch_id: owner.branchId,
      client_ref: crypto.randomUUID(),
      lines: [{ kind: 'service', service_id: svc!.id, qty: 1 }],
      gift_card: { code, amount_minor: svc!.price_minor },
      payments: [],
    },
  });
  if (error) throw error;
  const sale = data as { sale_id: string; number: number; receipt_no: string | null };
  return { saleId: sale.sale_id, receipt: sale.receipt_no ?? `Sale #${sale.number}` };
}

test('Customers & Loyalty in More and the sidebar, and the Home card until something is set up or Not Now', async ({
  page,
  mode,
  device,
}) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);

  // More: the new group after Business, with its four rows.
  await tab(page, 'more');
  await expect(text(page, 'Customers & Loyalty')).toBeVisible();
  for (const row of ['packages', 'memberships', 'loyalty', 'giftCards'])
    await expect(id(page, `more-${row}`)).toBeVisible();
  const plan = await id(page, 'more-plan').boundingBox();
  const packages = await id(page, 'more-packages').boundingBox();
  expect(packages!.y).toBeGreaterThan(plan!.y);
  await id(page, 'more-giftCards').click();
  await expect(page).toHaveURL(/\/gift-cards$/);

  // Home: the card until Not Now, then gone on this device (still gone after a reload).
  await page.goto('/');
  const card = await homeCard(page, 'home-prepaid-tip');
  await expect(card).toContainText('New: Packages, Memberships And Loyalty');
  await id(page, 'home-prepaid-tip-set-up').click();
  await expect(page).toHaveURL(/\/settings\/packages$/);
  await page.goto('/');
  await id(page, 'home-prepaid-tip-not-now').click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Today's Queue").first()).toBeVisible();
  await expect(id(page, 'home-prepaid-tip')).toHaveCount(0);

  // Without Not Now it shows until a package exists.
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith('sq_prepaid_tip_')) localStorage.removeItem(k);
  });
  await page.reload();
  await expect(id(page, 'home-prepaid-tip')).toBeVisible();
  const { error } = await admin
    .from('packages')
    .insert({ business_id: owner.businessId, name: 'Tip Check Package', price_minor: 10_000 });
  if (error) throw error;
  await page.reload();
  await expect(page.getByText("Today's Queue").first()).toBeVisible();
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(id(page, 'home-prepaid-tip')).toHaveCount(0);

  // The computer sidebar has the same section.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(id(page, 'nav-giftCards')).toBeVisible();
  for (const row of ['packages', 'memberships', 'loyalty'])
    await expect(id(page, `nav-${row}`)).toBeVisible();
  await expect(text(page, 'Customers & Loyalty')).toBeVisible();

  // The front desk sells: Gift Cards only, and no Home card.
  const cashier = await createStaff(owner, 'cashier');
  const desk = await device();
  await staffOn(desk, mode, owner.code, cashier.username, cashier.password);
  await expect(id(desk, 'home-prepaid-tip')).toHaveCount(0);
  await tab(desk, 'more');
  await expect(id(desk, 'more-giftCards')).toBeVisible();
  await expect(id(desk, 'more-packages')).toHaveCount(0);
  await id(desk, 'more-giftCards').click();
  await expect(id(desk, 'gift-cards-search')).toBeVisible();
});

test('services: the starter note and Got It, Earns Stamps, Delete, and Archive then Restore for a service in use', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const fresh = `Fresh ${uid().slice(-4)}`;
  const { data: category } = await admin
    .from('service_categories')
    .select('id')
    .eq('business_id', owner.businessId)
    .limit(1)
    .single();
  const { data: added, error } = await admin
    .from('services')
    .insert({
      business_id: owner.businessId,
      category_id: category!.id,
      name: fresh,
      price_minor: 3_000,
      duration_min: 30,
    })
    .select('id')
    .single();
  if (error) throw error;
  await sellService(owner.client, owner, svc.name);
  await ownerOn(page, mode, owner.email, owner.password);

  // A new salon: "Check Your Services" is the next step until the starter note's Got It.
  await page.goto('/');
  await expect(id(page, 'home-setup')).toContainText('Next: check your services.');
  await tab(page, 'more');
  await id(page, 'more-services').click();
  await expect(id(page, 'services-starter-note')).toContainText('These are starter services.');
  await id(page, 'services-starter-got-it').click();
  await expect(id(page, 'services-starter-note')).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('businesses')
            .select('services_checked_at')
            .eq('id', owner.businessId)
            .single()
        ).data?.services_checked_at,
    )
    .toBeTruthy();
  await page.goto('/');
  await expect(id(page, 'home-setup')).toContainText('Next: add your staff.');

  // Earns Stamps: the service joins the Loyalty page's list.
  await page.goto('/services');
  await id(page, `service-${fresh}`).click();
  await id(page, 'service-earns-stamps').click();
  await id(page, 'service-save').click();
  await expect(text(page, 'Service saved')).toBeVisible();
  await expect
    .poll(
      async () =>
        (await admin.from('loyalty_services').select('service_id').eq('service_id', added.id)).data
          ?.length,
    )
    .toBe(1);

  // Delete: never sold or booked, so it goes completely.
  await id(page, `service-${fresh}`).click();
  await id(page, 'service-delete').click();
  await expect(id(page, 'service-delete-sheet')).toContainText('It will be deleted completely.');
  await id(page, 'service-delete-confirm').click();
  await expect(text(page, 'Service deleted')).toBeVisible();
  await expect(id(page, `service-${fresh}`)).toHaveCount(0);
  expect((await admin.from('services').select('id').eq('id', added.id)).data).toEqual([]);

  // Sold today: it can't be deleted; Archive instead, then Restore from the Archived tab.
  await id(page, `service-${svc.name}`).click();
  await id(page, 'service-delete').click();
  await id(page, 'service-delete-confirm').click();
  await expect(id(page, 'service-delete-sheet')).toContainText("so it can't be deleted");
  await id(page, 'service-delete-archive').click();
  await expect(text(page, 'Service archived')).toBeVisible();
  await id(page, 'services-tab-archived').click();
  await id(page, `service-restore-${svc.name}`).click();
  await expect(text(page, 'Service restored')).toBeVisible();
  await expect(id(page, `service-restore-${svc.name}`)).toHaveCount(0);
  const { data: kept } = await admin
    .from('services')
    .select('status')
    .eq('business_id', owner.businessId)
    .eq('name', svc.name)
    .single();
  expect(kept!.status).toBe('active');
});

test('gift cards: Active and Used Up, balance and uses with links to the sale, search, and Sell Gift Card', async ({
  page,
  mode,
}) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const name = `Noura ${uid().slice(-4)}`;
  const customerId = await newCustomer(owner, name, '+971 50 246 8135');
  const partly = await sellGiftCard(owner, 10_000, customerId);
  const spent = await sellGiftCard(owner, svc.price);
  const use = await payWithGiftCard(owner, svc.name, partly);
  await payWithGiftCard(owner, svc.name, spent);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/gift-cards');

  // Active: the card with money left, its customer and balance; its uses link to the sale.
  const row = id(page, `gift-card-${partly}`);
  await expect(row).toContainText(name);
  await expect(row).toContainText(`${aed(10_000 - svc.price)} left of ${aed(10_000)}`);
  await expect(row).toContainText('Sold ');
  await expect(id(page, `gift-card-${spent}`)).toHaveCount(0);
  await id(page, `gift-card-uses-${partly}`).click();
  const history = id(page, `gift-card-history-${partly}`);
  await expect(history).toContainText(`Used ${aed(svc.price)} on`);
  await expect(history).toContainText(use.receipt);
  await history.getByRole('link').first().click();
  await expect(page).toHaveURL(new RegExp(`/sales/${use.saleId}$`));

  // Search by phone digits, by name, by code (any case, no dash).
  await page.goto('/gift-cards');
  await id(page, 'gift-cards-search').fill('246 81');
  await expect(id(page, `gift-card-${partly}`)).toBeVisible();
  await id(page, 'gift-cards-search').fill(name.toLowerCase());
  await expect(id(page, `gift-card-${partly}`)).toBeVisible();
  await id(page, 'gift-cards-search').fill('nothing like this');
  await expect(id(page, `gift-card-${partly}`)).toHaveCount(0);

  // Used Up: the card spent in full, with no customer.
  await id(page, 'gift-cards-search').fill('');
  await id(page, 'gift-cards-tab-usedUp').click();
  const used = id(page, `gift-card-${spent}`);
  await expect(used).toContainText('No customer');
  await expect(used).toContainText(`${aed(0)} left of ${aed(svc.price)}`);
  await id(page, 'gift-cards-search').fill(spent.replace('-', '').toLowerCase());
  await expect(used).toBeVisible();

  // Sell Gift Card opens Quick Sale's gift card item (Quick Sale may tidy the address once it has opened it).
  const opened = page.waitForURL(/\/sale\?item=gift_card/);
  await id(page, 'gift-cards-sell').click();
  await opened;
});
