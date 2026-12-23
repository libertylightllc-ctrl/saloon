/**
 * Prepaid clarity (owner's brief, 23 Dec 2026) on the screens: Choose Customer at the top of Sale marks what is prepaid;
 * checkout shows what to use first and takes the most points the bill allows; the receipt says what is left, the next
 * payment and what points are worth, with a link to the card; a gift card has names, a page, and a new code; the
 * holders and the Prepaid & Loyalty report, for the owner and for a manager.
 */
import { readFileSync } from 'node:fs';

import { admin, createStaff, latestSale } from './support/api';
import { expect, test } from './support/fixtures';
import { prepaidSalon, receiptPath, saleOf } from './support/prepaid';
import { expectMoney, id, ownerOn, staffOn } from './support/ui';

test('sale and checkout: Choose Customer, Prepaid tiles, Use First, Use Maximum, and the receipt after', async ({
  page,
  mode,
  device,
}) => {
  const s = await prepaidSalon(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/sale');
  await expect(id(page, `tile-prepaid-${s.svc.name}`)).toHaveCount(0);
  await id(page, 'sale-customer').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Karim').click();
  // 9 sessions and 4 visits.
  await expect(id(page, `tile-prepaid-${s.svc.name}`)).toHaveText('Prepaid · 13 left');

  await id(page, `tile-${s.svc.name}-add`).click();
  await id(page, 'custom-item').click();
  await id(page, 'custom-name').fill('Hair Mask');
  await id(page, 'custom-price').fill('40');
  await id(page, 'custom-add').click();
  await id(page, 'checkout').click();
  await expect(id(page, 'picked-customer')).toContainText('Rania Karim');
  const benefits = id(page, 'checkout-benefits');
  await expect(benefits).toContainText('Use First');
  await expect(benefits).toContainText(
    `${s.points} points, worth up to AED ${Math.floor(s.points / 100) * 10}.00 off`,
  );
  // Nothing is used until it is tapped. The first way is the membership's visit.
  await expectMoney(page, 'checkout-due', s.svc.price + 4_000);
  await expect(benefits.locator('[data-testid^="benefit-"]').first()).toHaveAttribute(
    'data-testid',
    `benefit-membership-${s.svc.name}`,
  );
  await id(page, `benefit-membership-${s.svc.name}`).click();
  await expectMoney(page, 'checkout-due', 4_000);
  const rewards = Math.min(Math.floor(s.points / 100), 4);
  await id(page, 'points-max').click();
  await expectMoney(page, 'checkout-due', 4_000 - rewards * 1_000);
  await expect(id(page, 'points-max')).toHaveCount(0);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  // The customer's receipt: what is left, the next payment, the points, and the way to her card.
  const phone = await device();
  await phone.goto(await receiptPath((await latestSale(s.owner.branchId)).id));
  const receipt = phone.frameLocator('iframe[data-receipt-view]').locator('body');
  await expect(receipt).toContainText('next payment');
  await expect(receipt).toContainText('(pay at the salon)');
  await expect(receipt).toContainText(`${rewards * 100} used`);
  await expect(receipt.locator('a[href*="/card/"]').first()).toBeAttached();
  // The owner turns the card's link off for this branch.
  const off = await s.owner.client.rpc('update_branch', {
    p_branch: s.owner.branchId,
    p: { settings: { card_on_receipts: false } },
  });
  expect(off.error).toBeNull();
  await phone.goto(await receiptPath(s.soldId));
  await expect(receipt).toContainText('Not refundable after 7 days.');
  await expect(receipt.locator('a[href*="/card/"]')).toHaveCount(0);
});

test('a gift card for a friend: names, WhatsApp, its page, the buyer’s page, a new code and link', async ({
  page,
  mode,
  device,
}) => {
  const s = await prepaidSalon(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/sale?item=gift_card');
  await id(page, 'custom-price').fill('200');
  await id(page, 'gift-from-name').fill('Rania');
  await id(page, 'gift-to-name').fill('Huda');
  await id(page, 'gift-message-text').fill('Happy Birthday!');
  await id(page, 'custom-add').click();
  await id(page, 'sale-customer').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Karim').click();
  await id(page, 'checkout').click();
  await id(page, 'save-sale').click();
  const code = (await id(page, 'gift-card-code-sold').innerText()).trim();
  await page
    .context()
    .route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    id(page, `gift-card-send-${code}`).click(),
  ]);
  const message = new URL(popup.url()).searchParams.get('text') ?? '';
  await popup.close();
  expect(message).toContain('Hi Huda, Rania sent you a');
  const token = /\/gift\/([A-Za-z0-9_-]{24})/.exec(message)?.[1];
  expect(token).toBeTruthy();

  const phone = await device();
  await phone.goto(`/gift/${token}`);
  await expect(id(phone, 'gift-code')).toContainText(code);
  await expect(id(phone, 'gift-left')).toContainText('200');
  await expect(id(phone, 'gift-message')).toContainText('Happy Birthday!');

  // The friend's money is not the buyer's: listed under Gift Cards Bought.
  await page.goto(`/customers/${s.customerId}`);
  await expect(id(page, 'gift-bought')).toContainText('Huda');
  await expect(id(page, 'customer-gift-balance')).toHaveCount(0);

  // A new code and link: the old page stops.
  await page.goto('/gift-cards');
  await id(page, `gift-card-new-code-${code}`).click();
  await id(page, 'prepaid-reason').fill('Sent to a stranger');
  await id(page, 'gift-card-new-code-confirm').click();
  await expect(id(page, `gift-card-${code}`)).toHaveCount(0);
  await phone.reload();
  await expect(id(phone, 'gift-card-gone')).toBeVisible();
  const { data: now } = await admin
    .from('gift_cards')
    .select('token, balance_minor')
    .eq('business_id', s.owner.businessId)
    .single();
  expect(now!.balance_minor).toBe(20_000);
  await phone.goto(`/gift/${now!.token}`);
  await expect(id(phone, 'gift-left')).toContainText('200');
});

test('who holds what: the package’s holders, the report and its CSV, for the owner and for a manager', async ({
  page,
  mode,
  device,
}) => {
  const s = await prepaidSalon(mode);
  await saleOf(s.owner, [{ kind: 'gift_card', unit_price_minor: 15_000, qty: 1 }], 15_000, {
    customer_id: s.customerId,
  });
  const manager = await createStaff(s.owner, 'cashier', { name: 'Mona Manager' });
  const promoted = await s.owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' });
  expect(promoted.error).toBeNull();
  await ownerOn(page, mode, s.owner.email, s.owner.password);

  await page.goto('/settings/packages');
  await id(page, `package-counts-${s.packageName}`).click();
  await expect(id(page, 'package-holder-Rania Karim')).toContainText('9');
  await id(page, 'package-holders-report').click();
  await expect(id(page, 'prepaid-report')).toBeVisible();
  // Nine sessions at a tenth of the price each.
  await expect(id(page, 'report-kpi-owed')).toContainText(((s.svc.price * 8 * 9) / 1000).toFixed(2));
  await expect(id(page, 'prepaid-books')).toContainText('The same as in your books');
  const csv = async (p: typeof page) => {
    const [file] = await Promise.all([p.waitForEvent('download'), id(p, 'report-csv').click()]);
    return readFileSync((await file.path())!, 'utf8');
  };
  expect(await csv(page)).toMatch(/Rania Karim[\s\S]*765/);
  await page.goto('/reports?type=prepaid&section=gift_cards');
  await expect(id(page, 'prepaid-report')).toContainText('150');
  await expect(id(page, 'prepaid-books')).toContainText('The same as in your books');
  await page.goto('/reports?type=prepaid&section=points');
  await expect(id(page, 'prepaid-report')).toContainText('Rania Karim');

  // A manager: the lists, without what is owed and without phones.
  const phone = await device();
  await staffOn(phone, mode, s.owner.code, manager.username, manager.password);
  await phone.goto('/reports?type=prepaid');
  await expect(id(phone, 'prepaid-report')).toContainText('Rania Karim');
  await expect(id(phone, 'report-kpi-owed')).toHaveCount(0);
  await expect(id(phone, 'prepaid-books')).toHaveCount(0);
  const theirs = await csv(phone);
  expect(theirs).toContain('Rania Karim');
  expect(theirs).not.toContain('765');
});
