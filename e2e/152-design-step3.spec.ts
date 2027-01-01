/**
 * The new look, step 3 (owner, 29 Dec 2026): More with tiles and "Find A Page", Settings and Your Account on their own pages; every
 * login still reaches every page it had. With E2E_SHOTS=1 it keeps pictures of the pages for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, sellService } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { back, customerRules, id, idStarts, ownerOn, staffOn, tab } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const SIZES = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'computer', width: 1280, height: 860 },
];
const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d3-${name}.png` });
const tooWide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

test('More: tiles in four groups, Find A Page, Settings and Your Account; Sign Out stays on More', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  for (const group of ['money', 'team', 'salon', 'customers']) await expect(id(page, `more-group-${group}`)).toBeVisible();
  await expect(id(page, 'sign-out')).toBeVisible();
  await expect(id(page, 'more-salon-code')).toContainText(owner.code);
  // Three tiles in a row on a phone.
  const tops = await id(page, 'more-group-money')
    .locator('[data-testid^="more-"]')
    .evaluateAll((els) => els.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 3)).size).toBe(1);
  expect(tops[3]).toBeGreaterThan(tops[0]!);

  // Find A Page: a tile, a settings page, something of Your Account, and nothing at all.
  await id(page, 'more-find').fill('gift');
  await expect(id(page, 'more-found').locator('[data-testid^="more-"]')).toHaveCount(1);
  await id(page, 'more-find').fill('backup');
  await expect(id(page, 'more-backup')).toBeVisible();
  await id(page, 'more-find').fill('zzz');
  await expect(id(page, 'more-find-none')).toBeVisible();
  await expect(id(page, 'sign-out')).toBeVisible();
  await id(page, 'more-find').fill('pin');
  await id(page, 'more-pin').click();
  await expect(page).toHaveURL(/\/account$/);
  await back(page);

  await page.goto('/more');
  await id(page, 'more-settings').click();
  await expect(page).toHaveURL(/\/settings$/);
  for (const row of ['branch', 'controls', 'branches', 'backup', 'plan']) await expect(id(page, `more-${row}`)).toBeVisible();
  await id(page, 'more-branch').click();
  await expect(page).toHaveURL(/\/settings\/branch$/);
  await back(page);
  await back(page);
  await id(page, 'more-account').click();
  for (const row of ['profile', 'language', 'refresh', 'pin', 'support', 'privacy', 'terms', 'delete-account']) await expect(id(page, `more-${row}`)).toBeVisible();
  await expect(id(page, 'account-salon-code')).toContainText(owner.code);
});

test('a stylist sees only their own pages, has no Settings, and cannot open it by address', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff');
  await page.setViewportSize(PHONE);
  await staffOn(page, mode, owner.code, stylist.username, stylist.password);
  await tab(page, 'more');
  await expect(id(page, 'more-account')).toBeVisible();
  for (const row of ['settings', 'payroll', 'expenses', 'staff', 'salon-code']) await expect(id(page, `more-${row}`)).toHaveCount(0);
  await id(page, 'more-account').click();
  await expect(id(page, 'more-language')).toBeVisible();
  for (const row of ['delete-account']) await expect(id(page, `more-${row}`)).toHaveCount(0);
  await expect(id(page, 'account-salon-code')).toHaveCount(0);
  await page.goto('/settings');
  await expect(page.getByRole('heading').filter({ visible: true }).first()).toBeVisible();
  await expect(idStarts(page, 'more-branch')).toHaveCount(0);
  await expect(idStarts(page, 'more-plan')).toHaveCount(0);
});

test('the sale: search, tiles, a percentage off, a split payment, cash and what to give back', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 20_000 });
  const svc = SERVICE[mode];
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'sale');
  // Search: by part of the name; nothing found says so; the tab chosen comes back when it is empty again.
  await id(page, 'sale-find').fill('zzzz');
  await expect(id(page, 'sale-find-none')).toBeVisible();
  await id(page, 'sale-find').fill(svc.name.slice(0, 5).toLowerCase());
  await expect(id(page, `tile-${svc.name}-add`)).toBeVisible();
  await id(page, 'sale-find').fill('');
  // A tile: a tap adds, minus takes away, the circle counts.
  await id(page, `tile-${svc.name}-add`).click();
  await id(page, `tile-${svc.name}-plus`).click();
  await expect(id(page, `tile-${svc.name}-count`)).toHaveText('2');
  await id(page, `tile-${svc.name}-minus`).click();
  await expect(id(page, `tile-${svc.name}-count`)).toHaveText('1');
  // Minus, how many and plus stand in one row, also on the smallest phone and with two figures.
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const row = await Promise.all(['minus', 'count', 'mark'].map(async (part) => (await id(page, `tile-${svc.name}-${part}`).boundingBox())!));
    const middles = row.map((b) => b.y + b.height / 2);
    expect(Math.max(...middles) - Math.min(...middles), `one row at ${width}`).toBeLessThanOrEqual(2);
    expect(row[0]!.x + row[0]!.width).toBeLessThanOrEqual(row[1]!.x + 1);
    expect(row[1]!.x + row[1]!.width).toBeLessThanOrEqual(row[2]!.x + 1);
  }
  await page.setViewportSize(PHONE);
  if (shots) await shoot(page, `sale-basket-${mode}`);
  await id(page, 'checkout').click();
  // Save Sale is in view from the start.
  await expect(id(page, 'save-sale')).toBeInViewport();
  await id(page, 'add-discount').click();
  await id(page, 'discount-10').click();
  const due = svc.price - Math.round(svc.price / 10);
  await expect(id(page, 'checkout-due')).toContainText((due / 100).toFixed(2));
  await expect(id(page, 'add-discount')).toContainText((svc.price / 1000).toFixed(2));
  // Cash: less than the bill, then more.
  await id(page, 'cash-received').fill('1');
  await expect(id(page, 'cash-back')).toContainText(((due - 100) / 100).toFixed(2));
  await id(page, `cash-quick-${due}`).click();
  await expect(id(page, 'cash-back')).toContainText('0.00');
  await id(page, 'cash-received').fill(String(due / 100 + 7));
  await expect(id(page, 'cash-back')).toContainText('7.00');
  if (shots) await shoot(page, `checkout-cash-${mode}`);
  // Split and back: the cash box is only there when all of it is cash.
  await id(page, 'pay-split').click();
  await expect(id(page, 'cash-received')).toHaveCount(0);
  await expect(id(page, 'split-remaining')).toBeVisible();
  await expect(id(page, 'save-sale')).toBeDisabled();
  await id(page, 'pay-card').click();
  await expect(id(page, 'split-remaining')).toHaveCount(0);
  if (shots) await shoot(page, `checkout-card-${mode}`);
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done-total')).toContainText((due / 100).toFixed(2));
});

test('a customer: Book, Sale, WhatsApp and Call, products to avoid, the fold; without a phone only Book and Sale', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const added = await admin
    .from('customers')
    .insert([
      { business_id: owner.businessId, name: 'Rania Demo', phone: '+971 50 111 2233', avoid_products: 'No ammonia colour', risk_flags: [], notes: 'Likes the window seat' },
      { business_id: owner.businessId, name: 'Sara Demo', phone: null, avoid_products: null, risk_flags: [], notes: null },
    ])
    .select('id, name');
  if (added.error) throw added.error;
  const who = (name: string) => added.data.find((c) => c.name === name)!.id;
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  for (const lang of ['en', 'ar', 'fr']) {
    await open(page, `/customers/${who('Rania Demo')}`, lang);
    for (const tile of ['book', 'sale', 'whatsapp', 'call']) await expect(id(page, `customer-${tile}`)).toBeVisible();
    await expect(id(page, 'customer-avoid')).toContainText('No ammonia colour');
    expect(await tooWide(page)).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `customer-${mode}-phone-${lang}`);
  }
  await open(page, `/customers/${who('Rania Demo')}`);
  await expect(id(page, 'customer-flags')).toHaveCount(0);
  await customerRules(page);
  await expect(id(page, 'customer-flags')).toBeVisible();
  if (shots) {
    await id(page, 'customer-flags').scrollIntoViewIfNeeded();
    await shoot(page, `customer-rules-${mode}-phone-en`);
    await page.setViewportSize(SIZES[2]!);
    await open(page, `/customers/${who('Rania Demo')}`);
    await shoot(page, `customer-${mode}-computer-en`);
    await page.setViewportSize(PHONE);
  }
  // Call is a phone link: checked, not dialled (a test computer has no phone app).
  await expect(id(page, 'customer-call')).toHaveAttribute('href', /^tel:\+?\d+$/);
  await open(page, `/customers/${who('Sara Demo')}`);
  await expect(id(page, 'customer-call')).toHaveCount(0);
  await expect(id(page, 'customer-whatsapp')).toHaveCount(0);
  await id(page, 'customer-sale').click();
  await expect(page).toHaveURL(/\/sale\?customer=/);
});

for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
  test(`the pages of step 3 fit in ${lang}`, async ({ page, mode }) => {
    test.setTimeout(240_000);
    const owner = await createOwner(mode);
    await ownerOn(page, mode, owner.email, owner.password);
    for (const size of SIZES) {
      if (size.name !== 'phone' && lang !== 'en' && lang !== 'ar') continue;
      await page.setViewportSize({ width: size.width, height: size.height });
      for (const path of ['more', 'settings', 'account', 'sale']) {
        await open(page, `/${path}`, lang);
        expect(await tooWide(page), `${path} ${size.name}`).toBeLessThanOrEqual(0);
        if (!shots) continue;
        await shoot(page, `${path}-${mode}-${size.name}-${lang}`);
        if (path !== 'more' || size.name === 'computer') continue;
        await id(page, 'sign-out').scrollIntoViewIfNeeded();
        await shoot(page, `${path}-end-${mode}-${size.name}-${lang}`);
      }
    }
  });
}

test.describe('a new salon', () => {
  test.use({ newHome: true });

  test('a manager sees the new salon’s Home and opens only the step their login may change; nothing more', async ({ page, mode }) => {
    const owner = await createOwner(mode);
    const boss = await createStaff(owner, 'cashier', { name: 'Mona Manager' });
    const { data: member } = await admin.from('members').select('id').eq('business_id', owner.businessId).eq('display_name', 'Mona Manager').single();
    expect((await owner.client.rpc('set_login_type', { p_member: member!.id, p_role: 'manager' })).error).toBeNull();
    await page.setViewportSize(PHONE);
    await staffOn(page, mode, owner.code, boss.username, boss.password);
    await expect(id(page, 'new-home')).toBeVisible({ timeout: 30_000 });
    await expect(id(page, 'new-step-services')).toContainText('The owner does this step');
    for (const step of ['type', 'services', 'team', 'link']) await expect(id(page, `new-step-${step}-open`)).toHaveCount(0);
    await expect(id(page, 'home-setup-bring')).toHaveCount(0);
    expect(await tooWide(page)).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `manager-new-${mode}`);
    await id(page, 'new-step-hours-open').click();
    await expect(page).toHaveURL(/\/settings\/hours$/);
    await page.goto('/');
    await id(page, 'new-home-usual').click();
    await expect(id(page, 'new-home')).toHaveCount(0);
    await expect(id(page, 'kpi-sales')).toBeVisible();
  });
});

test('a customer’s last visits name the service and the person, and the sale says how often they came', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const { data: customer } = await admin.from('customers').insert({ business_id: owner.businessId, name: 'Visit Demo', phone: '+971501112244' }).select('id').single().throwOnError();
  const lina = await createStaff(owner, 'staff', { name: 'Lina Haddad' });
  await sellService(owner.client, owner, SERVICE[mode].name, 'cash', customer!.id, await employeeOf(lina.memberId));
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  await open(page, `/customers/${customer!.id}`);
  await expect(id(page, 'customer-visit').first()).toContainText(SERVICE[mode].name);
  await expect(id(page, 'customer-visit').first()).toContainText('Lina');
  if (shots) await shoot(page, `customer-visits-${mode}`);
  await open(page, '/sale');
  await id(page, 'sale-customer').click();
  await id(page, 'customer-search').fill('Visit Demo');
  await page.getByText('Visit Demo').first().click();
  await expect(id(page, 'sale-customer')).toContainText('1 visit');
});

test('Home, Staff Today: each of the two amounts says what it is', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const lina = await createStaff(owner, 'staff', { name: 'Lina Haddad' });
  const { price } = SERVICE[mode];
  await sellService(owner.client, owner, SERVICE[mode].name, 'cash', undefined, await employeeOf(lina.memberId));
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, owner.email, owner.password);
  const row = id(page, 'home-staff-Lina Haddad');
  await expect(row).toContainText(`Sales: AED ${(price / 100).toFixed(2)}`, { timeout: 30_000 });
  await expect(row).toContainText(`CommissionAED ${(price / 1000).toFixed(2)}`);
  for (const lang of ['ar', 'fr', 'es', 'en']) {
    await open(page, '/', lang);
    await row.scrollIntoViewIfNeeded();
    expect(await tooWide(page), lang).toBeLessThanOrEqual(0);
    if (shots) await shoot(page, `home-staff-${mode}-${lang}`);
  }
});

test('someone already signed in who opens the sign-in page: Home, and the tab no longer says "Sign in"', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  // The website sends this page with its own tab name (scripts/site/pages.mjs).
  await page.addInitScript(() => {
    if (location.pathname !== '/sign-in') return;
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') document.title = 'Sign in – Saloqo';
    });
  });
  await page.goto('/sign-in');
  await expect(id(page, 'tab-index')).toBeVisible();
  await expect(page).toHaveTitle('Saloqo');
});
