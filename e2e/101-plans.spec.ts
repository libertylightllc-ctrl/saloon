/**
 * Starter, Advanced and Team on a real database (22 Dec 2026): a platform owner switches them on in the Console, an
 * owner sees the three prices and asks for Starter, what Starter leaves out says "Part Of Advanced" and is refused by
 * the database too, commission is paid once and undone, the 6th person asks for Team on Advanced and adds a price on Starter, and a lower-price country pays
 * its own list after a mobile number from there.
 *
 * The switch is one for the whole platform and every other browser test runs with it off, so this file runs only with
 * E2E_PLANS=1, on a database of its own. With E2E_SHOTS=1 it also takes the review pictures (two widths, five languages).
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, makePlatformAdmin, sellCustom, type Country, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn, text } from './support/ui';

test.skip(!process.env.E2E_PLANS, 'switches the plans on for the whole database');
test.describe.configure({ mode: 'default', timeout: 900_000 });

const INDIA: Country = { country_code: 'IN', currency: 'INR', timezone: 'Asia/Kolkata', tax_name: 'GST', tax_rate_bps: 0 };
const LANGS = ['en', 'ar', 'ur', 'es', 'pt'] as const;
const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date()).slice(0, 7);

const switchPlans = async (on: boolean) => {
  const { error } = await admin.from('platform_settings').update({ new_plans_on: on }).eq('id', true);
  if (error) throw error;
};
// On for every test here, so one that fails does not stop the others; the Console's own test starts with them off.
test.beforeEach(() => switchPlans(true));

const onPlan = async (o: Owner, plan: string) => {
  const { error } = await admin
    .from('subscriptions')
    .upsert({ business_id: o.businessId, plan, period_months: 3, paid_until: '2099-12-31', trial: false, access_type: 'paid', free_until: null });
  if (error) throw error;
};

/** The page in each language at 390 and 320 px; nothing may be wider than the phone. */
async function pictures(page: Page, mode: string, shots: { name: string; path: string; wait: string; full?: boolean; top?: boolean }[]) {
  if (!process.env.E2E_SHOTS) return;
  const wide: string[] = [];
  for (const lang of LANGS) {
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
      for (const s of shots) {
        await page.goto(s.path);
        await expect(id(page, s.wait).first()).toBeVisible({ timeout: 40_000 });
        // The part this is about, when it is below the first screen (the Console's plans card).
        await id(page, s.wait).first().scrollIntoViewIfNeeded();
        if (s.top) await id(page, s.wait).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(600);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) wide.push(`${s.name} ${lang} ${width}: ${over}px too wide`);
        // The header clips what does not fit, so the page is not wider: its help button is what gets lost.
        const help = await page.evaluate(() =>
          [...document.querySelectorAll('[data-testid="header-help"]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && (r.left < 0 || r.right > window.innerWidth)).length,
        );
        if (help > 0) wide.push(`${s.name} ${lang} ${width}: help button off the screen`);
        await page.screenshot({ path: `e2e-results/plans/${mode}/${s.name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
        if (s.full) {
          await id(page, s.wait).first().hover();
          await page.mouse.wheel(0, 700);
          await page.waitForTimeout(400);
          await page.screenshot({ path: `e2e-results/plans/${mode}/${s.name}-more-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
        }
      }
    }
  }
  await page.evaluate(() => localStorage.setItem('settings.language', 'en'));
  await page.setViewportSize({ width: 390, height: 844 });
  expect(wide).toEqual([]);
}

test('the Console switches the plans on, with a reason', async ({ page, mode }) => {
  await switchPlans(false);
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=settings');
  await expect(id(page, 'console-plans')).toBeVisible({ timeout: 40_000 });
  await expect(id(page, 'plan-price-standard-starter')).toContainText('29.97');
  // Before the plans are sold: a card page at each list's price, for no salon and with nothing recorded.
  const before = await admin.from('card_payments').select('id', { count: 'exact', head: true });
  const { data: listed } = await platform.client.rpc('admin_plan_lists');
  const rows = (listed as unknown as { prices: { price_list: string; plan: string; months: number; branch_minor: number }[] }).prices;
  for (const list of ['standard', 'lower']) {
    const { data, error } = await platform.client.functions.invoke('create-checkout', { body: { price_check: { list, plan: 'starter', months: 3 } } });
    expect(error).toBeNull();
    const asked = new URL((data as { checkout_url: string }).checkout_url).searchParams;
    const price = rows.find((r) => r.price_list === list && r.plan === 'starter' && r.months === 3)!.branch_minor;
    expect(asked.get('price')).toBe(String(price));
    expect(asked.get('request')).toMatch(/^price-check-/);
    await expect(id(page, `check-card-${list}`)).toContainText((price / 100).toFixed(2));
  }
  const other = await createOwner(mode);
  const refused = await other.client.functions.invoke('create-checkout', { body: { price_check: { list: 'lower', plan: 'starter', months: 3 } } });
  expect((refused.error as { context?: Response } | null)?.context?.status).toBe(403);
  const after = await admin.from('card_payments').select('id', { count: 'exact', head: true });
  expect(after.count).toBe(before.count);
  await page.route('https://checkout.creem.test/**', (r) => r.fulfill({ contentType: 'text/html', body: 'card page' }));
  await id(page, 'check-card-lower').click();
  await expect(page).toHaveURL(/checkout\.creem\.test.*request=price-check-/, { timeout: 40_000 });
  await page.goto('/console?tab=settings');
  await id(page, 'plans-switch').click();
  await expect(id(page, 'plans-switch-confirm')).toBeDisabled();
  await id(page, 'plans-switch-reason').fill('Browser test');
  await id(page, 'plans-switch-confirm').click();
  await expect(async () => {
    const { data } = await admin.from('platform_settings').select('new_plans_on').eq('id', true).single();
    expect(data!.new_plans_on).toBe(true);
  }).toPass();
  await pictures(page, mode, [{ name: 'console-plans', path: '/console?tab=settings', wait: 'console-plans', top: true, full: true }]);
});

test('an owner whose free time ended sees three plans and their totals, then asks for Starter', async ({ page, mode }) => {
  const owner = await createOwner(mode, { plan: false });
  await admin.from('platform_settings').update({ bank_transfer: true }).eq('id', true);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-billed-starter')).toContainText('29.97', { timeout: 40_000 });
  await expect(id(page, 'plan-monthly-starter')).toContainText('9.99');
  await expect(id(page, 'plan-billed-advanced')).toContainText('59.97');
  await expect(id(page, 'plan-billed-team')).toContainText('89.97');
  await id(page, 'plan-length-12').click();
  await expect(id(page, 'plan-billed-starter')).toContainText('95.90');
  await id(page, 'plan-length-3').click();
  await id(page, 'plan-option-starter').click();
  await expect(id(page, 'plan-due')).toContainText('29.97');
  await expect(id(page, 'plan-tax-line')).toHaveText('Prices exclude VAT, GST and other taxes.');
  await pictures(page, mode, [{ name: 'choose-plan', path: '/plan', wait: 'plan-chooser', full: true }]);
  const { error } = await owner.client.rpc('request_plan', { p_business: owner.businessId, p_months: 3, p_note: '', p_plan: 'starter' });
  expect(error).toBeNull();
  await page.goto('/plan');
  await expect(id(page, 'plan-requested')).toBeVisible();
});

test('in the free time an owner sees the plans; what is paid now starts after the last free day', async ({ page, mode }) => {
  const owner = await createOwner(mode, { plan: 'trial' });
  // A salon that paid once before and has free days ahead: nothing it buys may start before they end.
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const free = await admin.from('subscriptions').update({ access_type: 'paid', paid_until: day(-40), free_until: day(20) }).eq('business_id', owner.businessId);
  expect(free.error).toBeNull();
  await admin.from('platform_settings').update({ bank_transfer: true }).eq('id', true);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-billed-starter')).toContainText('29.97', { timeout: 40_000 });
  await expect(id(page, 'plan-status-line')).toContainText('Free until');
  await expect(id(page, 'plan-billed-advanced')).toContainText('59.97');
  await expect(id(page, 'plan-billed-team')).toContainText('89.97');
  await id(page, 'plan-option-starter').click();
  await expect(id(page, 'plan-change-line')).toContainText('You keep every free day');
  await expect(id(page, 'plan-request')).toBeVisible();
  await pictures(page, mode, [{ name: 'free-time', path: '/plan', wait: 'plan-chooser', full: true }]);

  // Paid (recorded in the Console): still free, the plan waits, and an upgrade starts on the same day.
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const paid = await platform.client.rpc('admin_activate', {
    p_business: owner.businessId, p_months: 3, p_amount_minor: 2997, p_note: 'Browser test', p_method: 'bank', p_plan: 'starter',
  });
  expect(paid.error).toBeNull();
  const { data: event } = await admin.from('plan_events').select('paid_from').eq('business_id', owner.businessId).eq('kind', 'activate').single();
  expect(event!.paid_from).toBe(day(21));
  await page.goto('/plan');
  await expect(id(page, 'plan-waiting')).toContainText('Starter starts on', { timeout: 40_000 });
  await expect(id(page, 'plan-status-line')).toContainText('Paid until');
  await id(page, 'plan-option-advanced').click();
  await expect(id(page, 'plan-due')).toContainText('30.00');
  await expect(id(page, 'plan-change-line')).toContainText('in place of the one you paid for');
  await pictures(page, mode, [{ name: 'free-time-paid', path: '/plan', wait: 'plan-waiting', full: true }]);
});

test('on Starter: what it leaves out is locked in the app and the database; products and commission work', async ({ page, mode, device }) => {
  const owner = await createOwner(mode, { openingCash: 200_000 });
  const gone = await createStaff(owner, 'staff', { name: 'Omar Haddad', commissionBps: 3000 });
  const here = await createStaff(owner, 'staff', { name: 'Lina Aziz', commissionBps: 2500 });
  const [goneId, hereId] = [await employeeOf(gone.memberId), await employeeOf(here.memberId)];
  await sellCustom(owner.client, owner, { cash: 20_000, employeeId: goneId });
  await sellCustom(owner.client, owner, { card: 12_000, employeeId: hereId });
  await admin.from('employees').update({ active: false }).eq('id', goneId);
  await onPlan(owner, 'starter');

  await ownerOn(page, mode, owner.email, owner.password);
  for (const [path, feature] of [
    ['/payroll', 'payroll'],
    ['/attendance', 'attendance'],
    ['/purchases', 'stock'],
    ['/settings/packages', 'packages'],
    ['/settings/memberships', 'memberships'],
    ['/settings/loyalty', 'loyalty'],
    ['/gift-cards', 'gift_cards'],
    ['/compliance', 'licences'],
    ['/accounts/close-period', 'accounting'],
  ] as const) {
    await page.goto(path);
    await expect(id(page, `locked-${feature}`).first(), path).toBeVisible({ timeout: 40_000 });
  }
  const refused = await owner.client.rpc('save_supplier', { p: { business_id: owner.businessId, name: 'Beauty Supply' } });
  expect(refused.error?.message).toContain('plan_feature: stock');

  // The simple product list: a name and a price.
  await page.goto('/inventory');
  // On screen first: a reload while the app still starts can land on another address.
  await expect(id(page, 'inventory-add').first()).toBeVisible({ timeout: 40_000 });
  const added = await owner.client.rpc('save_item', {
    p: { business_id: owner.businessId, name: 'Argan Shampoo', kind: 'retail', unit: 'pcs', sell_price_minor: 4500 },
  });
  expect(added.error).toBeNull();
  await page.reload();
  await expect(text(page, 'Argan Shampoo').first()).toBeVisible();
  // Supplies from before come below the products to sell, to read only.
  const older = await admin.from('inventory_items').select('id, name').eq('business_id', owner.businessId).neq('kind', 'retail').limit(1).single();
  const top = async (n: string) => (await id(page, n).first().boundingBox())!.y;
  expect(await top('item-Argan Shampoo')).toBeLessThan(await top('products-older'));
  expect(await top('products-older')).toBeLessThan(await top(`item-${older.data!.name}`));
  await page.goto(`/inventory/${older.data!.id}`);
  await expect(id(page, 'locked-stock').first()).toBeVisible();
  await expect(id(page, 'item-edit')).toHaveCount(0);

  // Commission: this month only for the person who has left; paid once, undone with a reason, paid again.
  await page.goto('/commission');
  await expect(id(page, 'commission-Omar Haddad')).toContainText('60.00');
  await expect(id(page, 'commission-mark-Lina Aziz')).toHaveCount(0);
  await id(page, 'commission-mark-Omar Haddad').click();
  await id(page, 'commission-pay-cash').click();
  await expect(id(page, 'commission-undo-Omar Haddad')).toBeVisible();
  const twice = await owner.client.rpc('mark_commission_paid', { p_employee: goneId, p_period: month, p_method: 'cash' });
  expect(twice.error?.message).toContain('commission_already_paid');
  const early = await owner.client.rpc('mark_commission_paid', { p_employee: hereId, p_period: month, p_method: 'cash' });
  expect(early.error?.message).toContain('month_not_over');
  await id(page, 'commission-undo-Omar Haddad').click();
  await id(page, 'commission-undo-reason').fill('Wrong person');
  await id(page, 'commission-undo-confirm').click();
  await expect(id(page, 'commission-mark-Omar Haddad')).toBeVisible();

  await pictures(page, mode, [
    { name: 'locked-payroll', path: '/payroll', wait: 'locked-payroll' },
    { name: 'products', path: '/inventory', wait: 'inventory-add' },
    { name: 'commission', path: '/commission', wait: 'commission-total' },
    { name: 'help-starter', path: '/help/starter-includes', wait: 'help-starter-includes' },
    { name: 'help-payroll', path: '/help/payroll', wait: 'locked-payroll' },
    { name: 'plan-starter', path: '/plan', wait: 'plan-status' },
    { name: 'more', path: '/more', wait: 'more-commission' },
  ]);

  const phone = await device();
  await staffOn(phone, mode, owner.code, here.username, here.password);
  await phone.goto('/pay');
  await expect(phone.getByText('30.00').first()).toBeVisible({ timeout: 40_000 });
  await pictures(phone, mode, [{ name: 'my-pay', path: '/pay', wait: 'mypay-commission' }]);
});

test('the 6th person: refused on Advanced, let in on Starter with their price on the Plan page', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await onPlan(owner, 'advanced');
  for (let i = 0; i < 4; i += 1) await createStaff(owner, 'staff');
  await expect(createStaff(owner, 'staff')).rejects.toThrow(/402 .*plan_people/);
  await onPlan(owner, 'starter');
  await createStaff(owner, 'staff');
  await createStaff(owner, 'staff');
  const { data } = await owner.client.rpc('plan_offers', { p_business: owner.businessId });
  const offer = (plan: string) => (data as { plans: { plan: string }[] }).plans.find((p) => p.plan === plan);
  expect(JSON.stringify(offer('starter'))).toContain('4791');
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-billed-starter')).toContainText('47.91', { timeout: 40_000 });
  await pictures(page, mode, [{ name: 'starter-7-people', path: '/plan', wait: 'plan-chooser', full: true }]);
});

test('a salon in India pays the lower list, after a mobile number from India', async ({ page, mode }) => {
  const owner = await createOwner(mode, { plan: false, country: INDIA });
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-billed-starter')).toContainText('17.97', { timeout: 40_000 });
  await expect(id(page, 'plan-billed-team')).toContainText('41.97');
  await expect(id(page, 'plan-phone')).toBeVisible();
  // What the price depends on, and why the number is asked: kindly, and without a word about other countries.
  await expect(id(page, 'plan-depends')).toHaveText('Your price depends on where your salon works.');
  await expect(id(page, 'plan-phone')).not.toContainText(/lower price|Lower Price|other countries/);
  const refused = await owner.client.rpc('request_plan', { p_business: owner.businessId, p_months: 3, p_note: '', p_plan: 'starter' });
  expect(refused.error?.message).toMatch(/phone_missing|phone_other_country/);
  // The salon's own code, wherever the owner is; the plan can be asked for once the number is saved.
  await expect(id(page, 'plan-phone-field-code')).toHaveText('+91');
  await pictures(page, mode, [{ name: 'lower-price', path: '/plan', wait: 'plan-phone' }]);
  await page.goto('/plan');
  await id(page, 'plan-phone-field').fill('98765 43210');
  await id(page, 'plan-phone-save').click();
  await expect(id(page, 'plan-phone')).toBeHidden();
  const asked = await owner.client.rpc('request_plan', { p_business: owner.businessId, p_months: 3, p_note: '', p_plan: 'starter' });
  expect(asked.error).toBeNull();
});

test('a salon that keeps the old price sees it beside the new plans', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await onPlan(owner, 'existing');
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/plan');
  await expect(id(page, 'plan-billed-existing')).toContainText('41.97', { timeout: 40_000 });
  await expect(id(page, 'plan-billed-starter')).toContainText('29.97');
  await pictures(page, mode, [{ name: 'old-price', path: '/plan', wait: 'plan-chooser' }]);
});
