/**
 * Review screenshots for Release 3 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a throwaway CI
 * branch). A made-up salon on a test database, in English, Arabic and Urdu at 390 px and 320 px: Settings → Packages,
 * Memberships, Loyalty; Quick Sale's Sell Package / Sell Membership; checkout with a package, a membership and the
 * stamp card; the sale-done sheet; the customer page (a membership due soon, in its grace period with Send Reminder,
 * paused); Refund Unused Sessions, and the refund screens saying points were already used; who can use a package;
 * Return Session on the sale's page; the private booking link and the receipt link. Pictures go to
 * e2e-results/r3/<look>/<lang>/<picture>-<size>.jpg; the WhatsApp receipt to <lang>/whatsapp.txt, the grace-days
 * reminder to <lang>/grace-reminder.txt. E2E_SHOTS_ONLY (a comma list of the groups below) takes only those.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Locator, Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
const LANGS = ['en', 'ar', 'ur'] as const;
const OUT = 'e2e-results/r3';
const ONLY = process.env.E2E_SHOTS_ONLY?.split(',').map((g) => g.trim());
type Group = 'settings-packages' | 'settings-memberships' | 'settings-loyalty' | 'sale-tiles' | 'checkout' | 'customer' | 'grace' | 'paused' | 'share' | 'refund-warning' | 'return' | 'links';
const want = (group: Group) => !ONLY || ONLY.includes(group);

const NAMES = {
  gents: { pkg: '10 Haircuts', pkgPrice: 20_000, mem: 'Monthly Haircuts', memPrice: 9_000, off: 'Gold Member' },
  ladies: { pkg: '10 Blow-Dries', pkgPrice: 65_000, mem: 'Monthly Blow-Dry', memPrice: 28_000, off: 'Gold Member' },
} as const;

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(700);
}

async function setLanguage(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
}

/** The part of the screen around `target`, brought into view. */
async function shotOf(page: Page, target: Locator, dir: string, file: string) {
  await expect(target).toBeVisible({ timeout: 30_000 });
  await target.scrollIntoViewIfNeeded();
  await settle(page);
  await target.scrollIntoViewIfNeeded();
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${file}.jpg`, type: 'jpeg', quality: 76 });
}

/** Each size in turn: `open` brings the screen up, `take` takes its pictures. */
async function atSizes(page: Page, open: () => Promise<void>, take: (size: string) => Promise<void>) {
  for (const size of SIZES) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await open();
    await take(size.name);
  }
}

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Moves a membership back in time (test database only), so its due date is `dueIn` days from today. */
async function dueIn(customerMembershipId: string, days: number) {
  const { data: cm } = await admin.from('customer_memberships').select('starts_on, paid_until').eq('id', customerMembershipId).single();
  const back = daysBetween(dubaiDate(0), cm!.paid_until as string) - days;
  await admin
    .from('customer_memberships')
    .update({ starts_on: addDays(cm!.starts_on as string, -back), paid_until: addDays(cm!.paid_until as string, -back) })
    .eq('id', customerMembershipId);
  const { data: periods } = await admin.from('membership_periods').select('id, starts_on, ends_on').eq('customer_membership_id', customerMembershipId);
  for (const p of periods ?? [])
    await admin
      .from('membership_periods')
      .update({ starts_on: addDays(p.starts_on as string, -back), ends_on: addDays(p.ends_on as string, -back) })
      .eq('id', p.id);
}

async function rpc<T>(owner: Owner, fn: string, p: object): Promise<T> {
  const { data, error } = await owner.client.rpc(fn, { p });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

const customerRow = async (owner: Owner, name: string, phone: string) =>
  (await admin.from('customers').insert({ business_id: owner.businessId, name, phone }).select('id').single()).data!.id as string;

/** The salon: loyalty on, a package, two memberships; three customers with what they bought. */
async function salon(mode: 'gents' | 'ladies', lang: string) {
  const n = NAMES[mode];
  const owner = await createOwner(mode, { openingCash: 50_000 });
  const stylist = await createStaff(owner, 'staff', { name: SERVICE[mode].staff, commissionBps: 1000 });
  const emp = await employeeOf(stylist.memberId);
  const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single();
  await admin
    .from('branches')
    .update({
      settings: { ...(branch!.settings as object), tax_confirmed: true, opening_cash_set: true, opening_stock_set: true, receipt_mode: 'whatsapp' },
      receipt_language: lang,
      receipt_language_2: lang === 'en' ? 'ar' : null,
    })
    .eq('id', owner.branchId);
  const { data: svc } = await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
  // A second branch, so the package, membership and loyalty forms show "All Branches" (they hide it for one branch).
  await rpc(owner, 'create_branch', { business_id: owner.businessId, name: 'Marina Branch' });
  const base = { business_id: owner.businessId, all_branches: true, branch_ids: [] };

  await rpc(owner, 'save_loyalty', {
    ...base,
    stamps_on: true, stamps_needed: 10, stamp_reward: 'free_service', stamp_reward_bps: null, stamp_expiry_months: 12, stamp_service_ids: [svc!.id],
    points_on: true, points_per_unit: 1, points_reward_points: 100, points_reward_minor: 1000, points_min: 100, points_expiry_months: 12,
    free_reward_commission: 'none',
  });
  const pkg = await rpc<string>(owner, 'save_package', {
    ...base, name: n.pkg, price_minor: n.pkgPrice, valid_months: 6, shareable: true, items: [{ service_id: svc!.id, sessions: 10 }],
  });
  const memberships = { visits_per_month: null, value_per_visit_minor: null, percent_bps: null, all_services: false, service_ids: [] as string[], grace_days: 3, carry_over: false };
  const mem = await rpc<string>(owner, 'save_membership', {
    ...base, ...memberships, name: n.mem, monthly_price_minor: n.memPrice, benefit: 'visits', visits_per_month: 4, service_ids: [svc!.id],
  });
  await rpc(owner, 'save_membership', { ...base, ...memberships, name: n.off, monthly_price_minor: 15_000, benefit: 'percent_off', percent_bps: 2000, all_services: true });

  // Mariam: the package (its first session on the same sale) and the membership, which earn points only; one more
  // session. Her stamp card, moved by hand from the salon's paper cards, is full: the reward shows at checkout.
  const mariam = await customerRow(owner, 'Mariam Saleh', '+971 50 214 7788');
  const sale = (lines: object[], customer: string, paid: number, extra: object = {}) =>
    rpc<{ sale_id: string }>(owner, 'create_sale', {
      branch_id: owner.branchId, client_ref: crypto.randomUUID(), customer_id: customer, employee_id: emp, lines,
      payments: paid ? [{ method: 'card', amount_minor: paid }] : [],
      ...extra,
    });
  await sale(
    [{ kind: 'package', package_id: pkg, qty: 1 }, { kind: 'package_use', package_line: 1, service_id: svc!.id, qty: 1 }, { kind: 'membership', membership_id: mem, qty: 1 }],
    mariam,
    n.pkgPrice + n.memPrice,
  );
  const { data: item } = await admin.from('customer_package_items').select('id, customer_packages!inner(customer_id)').eq('customer_packages.customer_id', mariam).single();
  const used = await sale([{ kind: 'package_use', customer_package_item_id: item!.id, qty: 1 }], mariam, 0);
  const ownMembership = async (customer: string) =>
    (await admin.from('customer_memberships').select('id').eq('customer_id', customer).single()).data!.id as string;
  await dueIn(await ownMembership(mariam), 4);
  await rpc(owner, 'adjust_loyalty', { branch_id: owner.branchId, customer_id: mariam, kind: 'stamps', delta: 10, reason: 'Paper stamp card' });

  // Salma: a package (points only), then 100 points spent on a visit. Refunding the package would take back points
  // she has already used: the refund screens say so before approval.
  const salma = await customerRow(owner, 'Salma Idris', '+971 56 418 2093');
  const salmaPackage = await sale([{ kind: 'package', package_id: pkg, qty: 1 }], salma, n.pkgPrice);
  await sale([{ kind: 'service', service_id: svc!.id, qty: 1 }], salma, (svc!.price_minor as number) - 1000, { points_use: 100 });

  // Huda: in her grace period. Reem: paused.
  const huda = await customerRow(owner, 'Huda Karim', '+971 55 380 1290');
  const reem = await customerRow(owner, 'Reem Nasser', '+971 52 907 6614');
  for (const c of [huda, reem]) await sale([{ kind: 'membership', membership_id: mem, qty: 1 }], c, n.memPrice);
  await dueIn(await ownMembership(huda), -1);
  await dueIn(await ownMembership(reem), -5);

  // Mariam's next booking, for her private link.
  const at = new Date(`${dubaiDate(3)}T11:00:00+04:00`).toISOString();
  const { data: visit, error } = await owner.client.rpc('create_appointment', {
    p: { branch_id: owner.branchId, kind: 'booking', customer_id: mariam, guest_name: null, service_ids: [svc!.id], employee_id: emp, scheduled_at: at },
  });
  if (error) throw error;
  const { data: appt } = await admin.from('appointments').select('booking_token').eq('id', visit as string).single();
  const { data: receipt } = await admin.from('sales').select('receipt_token').eq('id', used.sale_id).single();
  return {
    owner, names: n, mariam, huda, reem, salma, salmaSale: salmaPackage.sale_id, usedSale: used.sale_id,
    bookingToken: appt!.booking_token as string, receiptToken: receipt!.receipt_token as string,
  };
}

for (const lang of LANGS) {
  test(`Release 3, ${lang}`, async ({ browser, mode }) => {
    const dir = `${OUT}/${mode}/${lang}`;
    const s = await salon(mode, lang);
    const n = s.names;
    const svc = SERVICE[mode].name;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await setLanguage(page, lang);

    // Settings: Packages, Memberships, Loyalty.
    if (want('settings-packages')) await atSizes(page, () => page.goto('/settings/packages').then(() => undefined), async (size) => {
      await shotOf(page, id(page, `package-row-${n.pkg}`), dir, `settings-packages-${size}`);
      await id(page, `package-row-${n.pkg}`).click();
      await shotOf(page, id(page, 'package-name'), dir, `package-form-${size}`);
      await shotOf(page, id(page, 'package-branches-mode'), dir, `package-form-end-${size}`);
      await id(page, 'package-delete').click();
      await shotOf(page, id(page, 'package-delete-confirm'), dir, `package-delete-${size}`);
    });
    if (want('settings-memberships')) await atSizes(page, () => page.goto('/settings/memberships').then(() => undefined), async (size) => {
      await shotOf(page, id(page, `membership-row-${n.mem}`), dir, `settings-memberships-${size}`);
      // "20% Off" (Arafath, 17 Dec: the ordinary "%" in Arabic and Urdu too).
      await shotOf(page, id(page, `membership-row-${n.off}`), dir, `settings-membership-percent-${size}`);
      await id(page, `membership-row-${n.mem}`).click();
      await shotOf(page, id(page, 'membership-name'), dir, `membership-form-${size}`);
      await shotOf(page, id(page, 'membership-benefit'), dir, `membership-form-benefit-${size}`);
      await shotOf(page, id(page, 'membership-branches-mode'), dir, `membership-form-end-${size}`);
    });
    if (want('settings-loyalty')) await atSizes(page, () => page.goto('/settings/loyalty').then(() => undefined), async (size) => {
      await shotOf(page, id(page, 'loyalty-kind'), dir, `settings-loyalty-${size}`);
      await shotOf(page, id(page, 'loyalty-stamp-reward'), dir, `settings-loyalty-reward-${size}`);
      await shotOf(page, id(page, 'loyalty-points-per'), dir, `settings-loyalty-points-${size}`);
      await shotOf(page, id(page, 'loyalty-save'), dir, `settings-loyalty-end-${size}`);
    });

    // Quick Sale: the tiles and the package list.
    if (want('sale-tiles')) await atSizes(page, () => page.goto('/sale').then(() => undefined), async (size) => {
      await shotOf(page, id(page, 'sell-package'), dir, `sale-tiles-${size}`);
      await id(page, 'sell-package').click();
      await shotOf(page, id(page, `sell-package-${n.pkg}`), dir, `sell-package-${size}`);
    });

    // Checkout for Mariam: what she can use, then a session from her package; the sale done (once at each size).
    for (const size of want('checkout') ? SIZES : []) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/sale');
      await id(page, `tile-${svc}-add`).click();
      await id(page, 'checkout').click();
      await id(page, 'customer-search').fill('Mariam');
      await id(page, 'customer-result-Mariam Saleh').click();
      await shotOf(page, id(page, 'checkout-benefits'), dir, `checkout-benefits-${size.name}`);
      await id(page, `benefit-package-${svc}`).click();
      await shotOf(page, id(page, `benefit-off-${svc}`), dir, `checkout-from-package-${size.name}`);
      await shotOf(page, id(page, 'checkout-due'), dir, `checkout-due-${size.name}`);
      await id(page, 'save-sale').click();
      await shotOf(page, id(page, 'sale-done'), dir, `sale-done-${size.name}`);
      if (size.name === '390') {
        await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
        const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'share-receipt').click()]);
        await popup.waitForLoadState();
        writeFileSync(`${dir}/whatsapp.txt`, new URL(popup.url()).searchParams.get('text') ?? '');
        await popup.close();
      }
      await id(page, 'new-sale').click();
    }

    // The customer page: Mariam (package, membership due soon, stamps and points), Huda (grace), Reem (paused).
    if (want('customer')) await atSizes(page, () => page.goto(`/customers/${s.mariam}`).then(() => undefined), async (size) => {
      await shotOf(page, id(page, `customer-package-${n.pkg}`), dir, `customer-package-${size}`);
      await shotOf(page, id(page, `customer-membership-${n.mem}`), dir, `customer-membership-${size}`);
      await shotOf(page, id(page, 'customer-loyalty'), dir, `customer-loyalty-${size}`);
      await id(page, 'package-refund').click();
      await shotOf(page, id(page, 'prepaid-refund-confirm'), dir, `refund-unused-${size}`);
    });
    for (const [who, file] of [[s.huda, 'grace'], [s.reem, 'paused']] as const)
      if (want(file))
        await atSizes(page, () => page.goto(`/customers/${who}`).then(() => undefined), async (size) => {
          await shotOf(page, id(page, `customer-membership-${n.mem}`), dir, `customer-membership-${file}-${size}`);
        });
    // In the grace days, Send Reminder opens WhatsApp with "was due on …, please pay by …" (Arafath, 17 Dec).
    if (want('grace')) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/customers/${s.huda}`);
      await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
      const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'membership-remind').click()]);
      await popup.waitForLoadState();
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/grace-reminder.txt`, new URL(popup.url()).searchParams.get('text') ?? '');
      await popup.close();
    }

    // Who can use Mariam's package: a reason, and the front desk a manager's or the owner's PIN (Arafath, 17 Dec).
    if (want('share'))
      await atSizes(page, () => page.goto(`/customers/${s.mariam}`).then(() => undefined), async (size) => {
        await id(page, 'package-share').click();
        await id(page, 'prepaid-reason').fill('Her sister');
        await shotOf(page, id(page, 'prepaid-share-save'), dir, `package-share-${size}`);
      });

    // Salma's points were already used: Refund Unused Sessions, and Refund on the package's sale, say so first.
    if (want('refund-warning')) {
      await atSizes(page, () => page.goto(`/customers/${s.salma}`).then(() => undefined), async (size) => {
        await id(page, 'package-refund').click();
        await shotOf(page, id(page, 'refund-loyalty-warning'), dir, `refund-unused-warning-${size}`);
      });
      await atSizes(page, () => page.goto(`/sales/${s.salmaSale}`).then(() => undefined), async (size) => {
        await id(page, 'sale-refund').click();
        await id(page, 'refund-reason').fill('Moving away');
        await shotOf(page, id(page, 'refund-loyalty-warning'), dir, `sale-refund-warning-${size}`);
      });
    }

    // The sale's page: Return Session.
    if (want('return')) {
      await atSizes(page, () => page.goto(`/sales/${s.usedSale}`).then(() => undefined), async (size) => {
        await shotOf(page, id(page, `return-session-${svc}`), dir, `sale-return-${size}`);
        await id(page, `return-session-${svc}`).click();
        await shotOf(page, id(page, 'return-confirm'), dir, `sale-return-sheet-${size}`);
      });
      // Returned: the line says so ("تم الإرجاع" in Arabic, Arafath, 17 Dec).
      await id(page, 'return-reason').fill('Used by mistake');
      await id(page, 'return-confirm').click();
      await expect(id(page, 'return-confirm')).toBeHidden({ timeout: 15_000 });
      await atSizes(page, () => page.goto(`/sales/${s.usedSale}`).then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'session-returned'), dir, `sale-returned-${size}`);
      });
    }

    // The customer's own pages: the private booking link and the receipt link.
    if (!want('links')) return void (await context.close());
    const visitor = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai', reducedMotion: 'reduce' });
    const customer = await visitor.newPage();
    await customer.goto('/welcome');
    await setLanguage(customer, lang);
    await atSizes(customer, () => customer.goto(`/booking/${s.bookingToken}`).then(() => undefined), async (size) => {
      await shotOf(customer, id(customer, 'link-balances'), dir, `booking-link-${size}`);
    });
    await atSizes(customer, () => customer.goto(`/r/${s.receiptToken}`).then(() => undefined), async (size) => {
      await shotOf(customer, customer.locator('iframe[data-receipt-view]'), dir, `receipt-link-${size}`);
      await customer.mouse.wheel(0, 2_000);
      await settle(customer);
      await customer.screenshot({ path: `${dir}/receipt-link-end-${size}.jpg`, type: 'jpeg', quality: 76 });
    });
    await visitor.close();
    await context.close();
  });
}
