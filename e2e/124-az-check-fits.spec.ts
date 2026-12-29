/**
 * Every screen the A–Z check of 25 Dec 2026 changed, at 375 px in English and Arabic: nothing is wider than the phone.
 * With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, sellCustom, type Owner } from './support/api';
import { LANGS, countDay, moreServices, seen, soldOn, speak } from './support/azCheck';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { petSalon, visit } from './support/petSalon';
import { extra, id, ownerOn, tab } from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });

async function count(page: Page, amount: string, reason: string) {
  await id(page, 'closing-counted').fill(amount);
  await id(page, 'closing-reason').fill(reason);
  await id(page, 'closing-confirm').click();
  await id(page, 'closing-approve').click();
}

async function help(page: Page, name: string, article: string) {
  await page.goto(`/help/${article}`);
  await expect(id(page, 'help-short')).toBeVisible({ timeout: 30_000 });
  await seen(page, name);
}

async function tippedSalon(owner: Owner) {
  const omar = await employeeOf((await createStaff(owner, 'staff', { name: 'Omar' })).memberId);
  await createStaff(owner, 'staff', { name: 'Lina' });
  const unnamed = await sellCustom(owner.client, owner, { cash: 6_500, tip: 1_500 });
  await sellCustom(owner.client, owner, { card: 12_000, tip: 2_000, employeeId: omar });
  return { omar, unnamed };
}

for (const lang of LANGS) {
  const reason = lang === 'ar' ? 'أُعطيت الفكة مرتين' : 'Change given twice';

  test(`tips and payroll fit a phone: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode, { openingCash: 50_000 });
    const { omar, unnamed } = await tippedSalon(owner);
    expect((await owner.client.rpc('generate_payroll', { p_business: owner.businessId, p_period: dubaiDate(0).slice(0, 7) })).error).toBeNull();
    const last = await sellCustom(owner.client, owner, { card: 30_000, tip: 1_000, employeeId: omar });
    const wrong = await sellCustom(owner.client, owner, { card: 6_000, tip: 1_000, employeeId: omar });
    const back = await owner.client.rpc('refund_sale', {
      p: { sale_id: wrong.sale_id, amount_minor: 6_000, method: 'card', refund_tip: true, reason: 'Guest was unhappy', idempotency_key: crypto.randomUUID() },
    });
    expect(back.error).toBeNull();
    const shot = (name: string, focus?: string, at?: 'center' | 'start') => seen(page, `${mode}-${name}-${lang}`, focus, at);
    await ownerOn(page, mode, owner.email, owner.password);
    await speak(page, lang);

    await tab(page, 'sale');
    await id(page, `tile-${SERVICE[mode].name}-add`).click();
    await id(page, 'checkout').click();
    await id(page, 'checkout-staff-Omar').click();
    await (await extra(page, 'tip')).fill('15');
    await expect(id(page, 'tip-person')).toBeVisible();
    await shot('checkout-tip', 'tip-person');
    await page.goto(`/sales/${last.sale_id}`);
    await expect(id(page, 'sale-tip-people')).toBeVisible({ timeout: 30_000 });
    await shot('sale-tip', 'sale-tip-people');
    await page.goto('/cash-closing');
    await expect(id(page, 'unnamed-tips')).toBeVisible({ timeout: 30_000 });
    await shot('closing-unnamed-tips', 'unnamed-tips');
    await id(page, 'unnamed-tips').getByRole('button').click();
    await expect(id(page, 'name-tip')).toBeVisible();
    await shot('name-tip');
    await id(page, 'name-tip-Omar').click();
    await id(page, 'name-tip-save').click();
    await expect(id(page, 'unnamed-tips')).toHaveCount(0);
    await page.goto(`/sales/${unnamed.sale_id}`);
    await id(page, 'sale-change-tip').click();
    await expect(id(page, 'name-tip-now')).toBeVisible();
    await shot('move-tip');
    await page.goto('/reports');
    await expect(id(page, 'report-kpi-tips')).toBeVisible({ timeout: 30_000 });
    await shot('reports-tips', 'report-kpi-tips');
    await page.goto('/accounts');
    await expect(id(page, 'tips-owed')).toBeVisible({ timeout: 30_000 });
    await shot('accounting-tips', 'tips-account');
    await page.goto('/payroll');
    await expect(id(page, 'payroll-stale')).toBeVisible({ timeout: 30_000 });
    await shot('payroll-out-of-date');
  });

  test(`cash closing and its days fit a phone: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode, { openingCash: 20_000 });
    await soldOn(owner, 6, { cash: 3_000 });
    await countDay(owner, dubaiDate(-5));
    const noCash = await soldOn(owner, 4, { card: 32_000 });
    await soldOn(owner, 3, { cash: 2_000 });
    await soldOn(owner, 2, { cash: 4_500 });
    await sellCustom(owner.client, owner, { cash: 13_000 });
    const shot = (name: string, focus?: string, at?: 'center' | 'start') => seen(page, `${mode}-${name}-${lang}`, focus, at);
    await ownerOn(page, mode, owner.email, owner.password);
    await speak(page, lang);
    await shot('home');
    await page.goto('/reports');
    await expect(id(page, 'report-control')).toBeVisible({ timeout: 30_000 });
    await shot('control-summary', 'report-control');
    await page.goto(`/cash-closing/${noCash}`);
    await expect(id(page, 'closing-day-note')).toBeVisible({ timeout: 30_000 });
    await shot('closing-no-cash-day');
    await page.goto('/cash-closing');
    await expect(id(page, `closing-day-${noCash}`)).toBeVisible({ timeout: 30_000 });
    await shot('closing-history', `closing-day-${noCash}`);
    await count(page, '0', reason);
    await expect(id(page, 'closing-check-empty')).toBeVisible();
    await shot('closing-empty-drawer');
    await id(page, 'closing-check-empty-yes').click();
    await expect(id(page, 'closing-check-again')).toBeVisible();
    await shot('closing-count-again');
    await id(page, 'closing-second-count').fill('0');
    await id(page, 'closing-check-next').click();
    await expect(id(page, 'closing-check-confirm')).toBeVisible();
    await shot('closing-confirm-difference');
    await id(page, 'closing-check-send').click();
    await expect(id(page, 'closing-variance')).toBeVisible();
    await shot('closing-closed', 'closing-variance');
    await page.goto('/settings/controls');
    await expect(id(page, 'controls-cash-big')).toBeVisible({ timeout: 30_000 });
    await shot('controls', 'controls-cash-big');
    await help(page, `${mode}-help-cash-closing-${lang}`, 'cash-closing');
    await help(page, `${mode}-help-tips-${lang}`, 'tips');
  });

  test(`services, stock and the public page fit a phone: ${lang}`, async ({ page, mode }) => {
    const owner = await createOwner(mode);
    await moreServices(owner, ['Hot Towel', 'Head Massage', 'Face Mask', 'Eyebrow Shaping', 'Nose Wax']);
    const { data: slug, error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
    if (error) throw error;
    const added = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Amal Test', phone: '+971501234567' });
    expect(added.error).toBeNull();
    const shot = (name: string, focus?: string, at?: 'center' | 'start') => seen(page, `${mode}-${name}-${lang}`, focus, at);
    await ownerOn(page, mode, owner.email, owner.password);
    await speak(page, lang);
    await expect(id(page, 'home-hours-missing')).toBeVisible();
    await shot('home-set-hours', 'home-hours-missing');
    await expect(id(page, 'attention-low-stock-action')).toBeVisible();
    await shot('home-review', 'attention-low-stock');
    await page.goto('/appointment/new?kind=booking');
    await expect(id(page, 'pick-service-search')).toBeVisible({ timeout: 30_000 });
    await shot('new-booking-services', 'pick-service-search', 'start');
    await page.goto('/appointment/new?kind=walk_in');
    await expect(id(page, 'pick-service-search')).toBeVisible({ timeout: 30_000 });
    await shot('walk-in-services', 'pick-service-search', 'start');
    await page.goto('/inventory');
    await expect(id(page, 'inventory-order')).toBeVisible({ timeout: 30_000 });
    await shot('stock-new-bill');
    await page.goto('/customers');
    await expect(id(page, 'customer-Amal Test')).toBeVisible({ timeout: 30_000 });
    await shot('customers-phone');
    await page.goto('/settings/backup');
    await expect(id(page, 'backup-download')).toBeVisible({ timeout: 30_000 });
    await shot('backup');
    await page.goto(`/b/${slug as string}?lang=${lang}`);
    await expect(id(page, 'booking-service-search')).toBeVisible({ timeout: 30_000 });
    await shot('public-page');
  });

  test(`a pet salon’s services and tip fit a phone: ${lang}`, async ({ page, mode }) => {
    test.skip(mode === 'ladies', 'one salon type: pets');
    const s = await petSalon({ openingCash: 50_000 });
    const [max] = (await visit(s, { pets: [{ pet_id: s.max, employee_id: s.groomerId, one_person: true }] })) as [string];
    expect((await s.owner.client.rpc('start_pet_visit', { p: { id: max } })).error).toBeNull();
    const shot = (name: string, focus?: string, at?: 'center' | 'start') => seen(page, `pets-${name}-${lang}`, focus, at);
    await ownerOn(page, 'pets', s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/appointment/new?kind=booking');
    await id(page, 'customer-search').fill('Rania');
    await id(page, 'customer-result-Rania Haddad').click();
    await id(page, 'visit-pick-Max').click();
    await expect(id(page, 'visit-service-Max-Full Groom')).toBeVisible();
    await shot('new-booking-services', 'visit-service-Max-Full Groom');
    await page.goto(`/sale?appointment=${max}`);
    await expect(id(page, 'checkout')).toBeEnabled({ timeout: 30_000 });
    await id(page, 'checkout').click();
    await (await extra(page, 'tip')).fill('15');
    await expect(id(page, 'tip-person-Sami')).toHaveAttribute('aria-pressed', 'true');
    await shot('checkout-tip', 'tip-person');
  });
}
