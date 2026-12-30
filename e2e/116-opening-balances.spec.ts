/**
 * Opening Balances (Release 5B): stock, gift cards and packages from another app, with the total before saving; the tax
 * questions and the accountant's tick; paying with an old code; using a visit brought in; Cancel Balance up to its most
 * and never above; Undo; and that nobody but the owner can do any of it. Every person and code is invented.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, journalTotals, staffEmail, stockQty, userClient, type Mode, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { csv, expectFits, HUB, toCheck, xlsx } from './support/imports';
import { expectMoney, extra, id, ownerOn, snap, staffOn, tab, text } from './support/ui';

const open = async (page: Page, kind: 'stock' | 'gift_cards' | 'packages') => {
  await page.goto(HUB);
  await id(page, `bring-${kind}`).click();
  await expect(id(page, 'import-file')).toBeVisible();
};
/** A picture once the sheet has stopped moving. */
const snapSheet = async (page: Page, name: string, mode: Mode) => {
  await page.waitForTimeout(700);
  await snap(page, name, mode);
};
const next = (page: Page) => id(page, 'import-continue').click();
/** The check, the total, and the import itself. */
async function finish(page: Page, total: number) {
  await expect(id(page, 'import-to-total')).toBeEnabled({ timeout: 30_000 });
  await id(page, 'import-to-total').click();
  await expectMoney(page, 'import-total-value', total);
}
async function save(page: Page) {
  await id(page, 'import-start').click();
  await expect(id(page, 'import-counts')).toBeVisible({ timeout: 60_000 });
}
async function balanced(owner: Owner) {
  const books = await journalTotals(owner.businessId);
  expect(books.debit).toBe(books.credit);
}
const cards = [
  ['Gift Card Code', 'Balance', 'Name', 'Phone', 'Last Day'],
  ['OLD-1001', 200, 'Lina Sample', '+971 50 000 0051', dubaiDate(200)],
  ['OLD-1002', 150, '', '', ''],
  ['OLD-1003', 0, 'Omar Sample', '+971 50 000 0052', ''],
];
/** Gift cards taxed when used, as in Saloqo: no tick. */
async function bringCards(page: Page) {
  await open(page, 'gift_cards');
  await toCheck(page, 'cards.csv', csv(cards));
  await id(page, 'import-tax-no').click();
  await next(page);
  await expect(id(page, 'import-out')).toContainText('Nothing left');
  await finish(page, 35_000);
  await save(page);
}
const cardOf = async (owner: Owner, old: string) =>
  (await admin.from('gift_cards').select('id, code, old_code, balance_minor, status, sale_id').eq('business_id', owner.businessId).eq('old_code', old).maybeSingle()).data!;
const packages = (mode: Mode) => [
  ['Customer', 'Phone', 'Package', 'Service', 'Visits Left', 'Value Left', 'Last Day'],
  ['Rania Sample', '+971 50 000 0061', 'Six Visits', SERVICE[mode].name, 6, 567, dubaiDate(300)],
];
/** AED 567 with 5% tax inside: AED 540 before it, AED 90 a visit. */
async function bringPackage(page: Page, mode: Mode) {
  await open(page, 'packages');
  await toCheck(page, 'packages.csv', csv(packages(mode)));
  await id(page, 'import-tax-yes').click();
  await id(page, 'import-with-tax-yes').click();
  await next(page);
  await finish(page, 54_000);
  await save(page);
}

test('stock from an Excel file: a missing cost, the total, the count, and Undo', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(HUB);
  await expect(id(page, 'bring-stock')).toBeVisible();
  await snap(page, '5b-hub', mode);
  await open(page, 'stock');
  await toCheck(page, 'stock.xlsx', xlsx([
    ['Product', 'Quantity', 'Cost', 'Selling Price', 'Reorder Level'],
    ['Argan Oil Sample', 12, 40, 90, 3],
    ['Clay Mask Sample', 5, null, 60, null],
    ['Broken Row Sample', 'many', 5, null, null],
  ]));
  await expect(id(page, 'import-continue')).toBeDisabled();
  await id(page, 'import-cost-0').fill('20');
  await id(page, 'import-cost-0').blur();
  await snap(page, '5b-stock-cost', mode);
  await next(page);
  await expect(id(page, 'import-out')).toContainText('Broken Row Sample');
  await snap(page, '5b-stock-check', mode);
  await finish(page, 58_000);
  await snap(page, '5b-stock-total', mode);
  // Nothing is saved before the last tap.
  expect((await admin.from('imports').select('id').eq('business_id', owner.businessId)).data).toHaveLength(0);
  await save(page);
  await expect(id(page, 'import-counts-products_counted')).toHaveText('2');
  await snap(page, '5b-stock-done', mode);
  expect(await stockQty(owner.branchId, owner.businessId, 'Argan Oil Sample')).toBe(12);
  await balanced(owner);

  await id(page, 'import-done').click();
  await id(page, 'bring-import-stock').click();
  await id(page, 'import-undo').click();
  await id(page, 'import-undo-yes').click();
  await expect(id(page, 'import-status-undone')).toBeVisible();
  await snap(page, '5b-stock-undone', mode);
  const { data: left } = await admin.from('stock_levels').select('qty, inventory_items!inner(name, business_id)').eq('inventory_items.business_id', owner.businessId).eq('inventory_items.name', 'Argan Oil Sample');
  expect((left ?? []).reduce((n, r) => n + Number(r.qty), 0)).toBe(0);
  await balanced(owner);
});

test('gift cards: the tax tick, paying with the old code, cancelling what is left, and Undo keeps the used one', async ({ page, mode }) => {
  const price = SERVICE[mode].price;
  const owner = await createOwner(mode, { vat: true, openingCash: 50_000 });
  await ownerOn(page, mode, owner.email, owner.password);
  await open(page, 'gift_cards');
  await toCheck(page, 'cards.csv', csv(cards));
  await expect(id(page, 'import-continue')).toBeDisabled();
  // Tax was charged when they were sold: only after the accountant.
  await id(page, 'import-tax-yes').click();
  await expect(id(page, 'import-tax-warning')).toBeVisible();
  await expect(id(page, 'import-continue')).toBeDisabled();
  await id(page, 'import-tax-checked').click();
  await expect(id(page, 'import-continue')).toBeEnabled();
  await snap(page, '5b-cards-tax', mode);
  await next(page);
  await finish(page, 35_000);
  await expect(id(page, 'import-total-largest')).toContainText('200');
  await snap(page, '5b-cards-total', mode);
  await save(page);
  await id(page, 'import-done').click();
  await id(page, 'bring-import-gift_cards').click();
  await expect(id(page, 'import-tax-kept')).toBeVisible();
  const { data: kept } = await admin.from('imports').select('options').eq('business_id', owner.businessId).single();
  expect(kept!.options).toMatchObject({ tax_charged: true, tax_checked: true });

  // Paying: staff type the code the customer has.
  await page.goto('/sale');
  await id(page, `tile-${SERVICE[mode].name}-add`).click();
  await id(page, 'checkout').click();
  await (await extra(page, 'gift-card')).fill('old-1001');
  await id(page, 'gift-card-check').click();
  await expect(id(page, 'gift-card-applied')).toBeVisible();
  await expectMoney(page, 'checkout-due', 0);
  await snapSheet(page, '5b-cards-old-code', mode);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const used = await cardOf(owner, 'OLD-1001');
  expect(used).toMatchObject({ balance_minor: 20_000 - price, sale_id: null });

  // Found by the old code; the most is what is left.
  await page.goto('/gift-cards');
  await id(page, 'gift-cards-search').fill('OLD-1002');
  const other = await cardOf(owner, 'OLD-1002');
  await expect(id(page, `gift-card-${other.code}`)).toContainText('Old code: OLD-1002');
  await expect(id(page, `gift-card-${used.code}`)).toHaveCount(0);
  await snap(page, '5b-cards-list', mode);
  await id(page, `gift-card-cancel-${other.code}`).click();
  await expect(id(page, 'cancel-balance-most')).toContainText('150.00');
  await id(page, 'cancel-balance-back').fill('150.01');
  await id(page, 'prepaid-reason').fill('Left the salon');
  await expect(id(page, 'cancel-balance-confirm')).toBeDisabled();
  const above = await owner.client.rpc('cancel_opening_balance', { p: { branch_id: owner.branchId, gift_card_id: other.id, given_back_minor: 15_001, method: 'cash', reason: 'Too much' } });
  expect(above.error?.message).toContain('invalid_amount');
  await id(page, 'cancel-balance-back').fill('100');
  await snapSheet(page, '5b-cards-cancel', mode);
  await id(page, 'cancel-balance-confirm').click();
  await expect(text(page, 'Balance cancelled')).toBeVisible();
  expect(await cardOf(owner, 'OLD-1002')).toMatchObject({ status: 'cancelled', balance_minor: 0 });

  // Undo: the used card stays, and is listed.
  await page.goto(HUB);
  await id(page, 'bring-import-gift_cards').click();
  await id(page, 'import-undo').click();
  await id(page, 'import-undo-yes').click();
  await expect(id(page, 'import-status-undone')).toBeVisible();
  await expect(id(page, 'import-kept')).toContainText(used.code.slice(-4));
  await snap(page, '5b-cards-undone', mode);
  expect(await cardOf(owner, 'OLD-1001')).toMatchObject({ status: 'active', balance_minor: 20_000 - price });
  await balanced(owner);
});

test('a package: a visit used at checkout, then cancelled at most at its value left plus tax', async ({ page, mode }) => {
  const svc = SERVICE[mode].name;
  const owner = await createOwner(mode, { vat: true, openingCash: 100_000 });
  await ownerOn(page, mode, owner.email, owner.password);
  await bringPackage(page, mode);
  await expect(id(page, 'import-counts-packages_added')).toHaveText('1');
  const { data: pkg } = await admin.from('customer_packages').select('id, customer_id, sale_id').eq('business_id', owner.businessId).single();
  expect(pkg!.sale_id).toBeNull();

  await page.goto('/sale');
  await id(page, `tile-${svc}-add`).click();
  await id(page, 'checkout').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Sample').click();
  await id(page, `benefit-package-${svc}`).click();
  await expectMoney(page, 'checkout-due', 0);
  await snapSheet(page, '5b-package-use', mode);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();

  await page.goto('/reports?type=prepaid');
  await expect(id(page, 'prepaid-report')).toContainText('Rania Sample');
  await expect(id(page, 'prepaid-report')).toContainText('450.00');
  await snap(page, '5b-report', mode);

  // 5 visits of AED 90 are AED 450; with 5% tax AED 472.50.
  await page.goto(`/customers/${pkg!.customer_id}`);
  const card = id(page, 'customer-package-Six Visits');
  await expect(card).toContainText('5 left');
  await expect(card).toContainText('Brought in on');
  await expect(id(page, 'package-refund')).toHaveCount(0);
  await card.scrollIntoViewIfNeeded();
  await snap(page, '5b-package-customer', mode);
  await id(page, 'package-cancel-balance').click();
  await expect(id(page, 'cancel-balance-left')).toContainText('450.00');
  await expect(id(page, 'cancel-balance-most')).toContainText('472.50');
  await id(page, 'prepaid-reason').fill('Moving away');
  await id(page, 'cancel-balance-back').fill('472.51');
  await expect(id(page, 'cancel-balance-confirm')).toBeDisabled();
  await snapSheet(page, '5b-package-too-much', mode);
  const above = await owner.client.rpc('cancel_opening_balance', { p: { branch_id: owner.branchId, customer_package_id: pkg!.id, given_back_minor: 47_251, method: 'cash', reason: 'Too much' } });
  expect(above.error?.message).toContain('too_much_given_back: 47250');
  await id(page, 'cancel-balance-back').fill('472.50');
  await snapSheet(page, '5b-package-cancel', mode);
  await id(page, 'cancel-balance-confirm').click();
  await expect(text(page, 'Balance cancelled')).toBeVisible();
  expect((await admin.from('customer_packages').select('status').eq('id', pkg!.id).single()).data).toEqual({ status: 'cancelled' });
  await balanced(owner);
});

test('nobody but the owner: no Bring Your Data, no Cancel Balance, and the database refuses too', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { vat: true });
  await ownerOn(page, mode, owner.email, owner.password);
  await bringCards(page);
  const card = await cardOf(owner, 'OLD-1001');
  const manager = await createStaff(owner, 'cashier', { name: 'Mona' });
  expect((await owner.client.rpc('set_login_type', { p_member: manager.memberId, p_role: 'manager' })).error).toBeNull();
  const cashier = await createStaff(owner, 'cashier', { name: 'Sami' });

  const other = await device();
  await staffOn(other, mode, owner.code, manager.username, manager.password);
  await tab(other, 'more');
  await expect(id(other, 'more-giftCards')).toBeVisible();
  await expect(id(other, 'more-bringData')).toHaveCount(0);
  await other.goto(`${HUB}/import?kind=gift_cards`);
  await expect(id(other, 'import-file')).toHaveCount(0);
  await other.goto('/gift-cards');
  await expect(id(other, `gift-card-${card.code}`)).toContainText('OLD-1001');
  await expect(id(other, `gift-card-cancel-${card.code}`)).toHaveCount(0);

  for (const who of [manager, cashier]) {
    const client = await userClient(staffEmail(owner.code, who.username), who.password);
    const cancel = await client.rpc('cancel_opening_balance', { p: { branch_id: owner.branchId, gift_card_id: card.id, given_back_minor: 0, reason: 'Not allowed' } });
    expect(cancel.error).not.toBeNull();
    const start = await client.rpc('import_start', { p: { branch_id: owner.branchId, kind: 'gift_cards', source: 'file', rows: 1, options: { tax_charged: false } } });
    expect(start.error).not.toBeNull();
  }
  expect(await cardOf(owner, 'OLD-1001')).toMatchObject({ status: 'active', balance_minor: 20_000 });
  // Another salon can't use the old code.
  const stranger = await createOwner(mode);
  const found = await stranger.client.rpc('gift_card_balance', { p_branch: stranger.branchId, p_code: 'OLD-1001' });
  expect(found.error).not.toBeNull();
});

for (const lang of ['en', 'ar', 'ur', 'es', 'fr'])
  test(`the new steps fit a phone at 390 and 320 px: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(120_000);
    const owner = await createOwner(mode, { vat: true });
    await ownerOn(page, mode, owner.email, owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 760 });
      await page.goto(HUB);
      await expect(id(page, 'bring-packages')).toBeVisible();
      await expectFits(page, `hub ${lang} ${width}`);
      await open(page, 'packages');
      await toCheck(page, 'packages.csv', csv(packages(mode).map((r) => r.filter((_, i) => i !== 5))));
      await id(page, 'import-tax-no').click();
      await expect(id(page, 'import-tax-warning')).toBeVisible();
      await expectFits(page, `about ${lang} ${width}`);
      await id(page, 'import-tax-checked').click();
      await next(page);
      await expect(id(page, 'import-visit-0')).toBeVisible();
      await expectFits(page, `values ${lang} ${width}`);
      if (width === 390 && lang !== 'en') await snap(page, `5b-values-${lang}`, mode);
      await next(page);
      await id(page, 'import-to-total').click();
      await expect(id(page, 'import-total')).toBeVisible();
      await expectFits(page, `total ${lang} ${width}`);
      if (width === 390 && lang !== 'en') await snap(page, `5b-total-${lang}`, mode);
    }
  });
