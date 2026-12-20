/**
 * Review screenshots for Release 3.1 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a throwaway CI
 * branch). A made-up salon on a test database, in English, Arabic and Urdu at 390 px and 320 px, both looks. Pictures
 * go to e2e-results/r31/<look>/<lang>/<picture>-<size>.jpg; the card's WhatsApp message to <lang>/card-whatsapp.txt;
 * the printable card as <lang>/card.pdf with its page size in <lang>/card-pdf.txt. The website calculator (one look:
 * the website has one) goes to e2e-results/r31/site/<lang>/. E2E_SHOTS_ONLY (a comma list of the groups below) takes
 * only those.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Locator, Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn, staffOn, tab } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
] as const;
const LANGS = ['en', 'ar', 'ur'] as const;
const OUT = 'e2e-results/r31';
const ONLY = process.env.E2E_SHOTS_ONLY?.split(',').map((g) => g.trim());
type Group =
  | 'empty' | 'home' | 'menus' | 'services' | 'packages' | 'memberships' | 'loyalty' | 'customers' | 'same-phone' | 'badges'
  | 'customer-page' | 'gift-cards' | 'stylist' | 'card' | 'card-pdf' | 'calculator' | 'money';
const want = (group: Group) => !ONLY || ONLY.includes(group);
/** How money is written in Spanish, French and Portuguese (owner's question, 20 Dec 2026): one picture each, asked for
 *  by name ('money'), in the ladies look. */
const MONEY_LANGS = ['es', 'fr', 'pt'] as const;
const RUN_LANGS: readonly string[] = ONLY?.includes('money') ? [...LANGS, ...MONEY_LANGS] : LANGS;

const NAMES = {
  gents: { pkg: '10 Haircuts', pkgPrice: 20_000, pkg2: '5 Beard Trims', pkg2Service: 'Beard Trim', pkg2Price: 4_000, old: 'Summer Haircuts', mem: 'Monthly Haircuts', memPrice: 9_000, unl: 'Unlimited Haircuts' },
  ladies: { pkg: '10 Blow-Dries', pkgPrice: 65_000, pkg2: '5 Manicures', pkg2Service: 'Manicure', pkg2Price: 30_000, old: 'Summer Blow-Dries', mem: 'Monthly Blow-Dry', memPrice: 28_000, unl: 'Unlimited Blow-Dry' },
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

/** Moves a membership back in time (test database only), so its due date is `days` days from today. */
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

/** The card's private link, as Open Card gives it to the salon's staff. */
async function cardToken(owner: Owner, customer: string) {
  const { data, error } = await owner.client.rpc('customer_card', { p_branch: owner.branchId, p_customer: customer });
  if (error) throw new Error(`customer_card: ${error.message}`);
  return data as string;
}

/** A new salon in `lang` (its receipts and card), with nothing on sale yet. */
async function newSalon(mode: 'gents' | 'ladies', lang: string) {
  const owner = await createOwner(mode, { openingCash: 50_000 });
  const stylist = await createStaff(owner, 'staff', { name: SERVICE[mode].staff, commissionBps: 1000 });
  const emp = await employeeOf(stylist.memberId);
  const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single();
  await admin
    .from('branches')
    .update({
      settings: { ...(branch!.settings as object), tax_confirmed: true, opening_cash_set: true, opening_stock_set: true, receipt_mode: 'whatsapp' },
      receipt_language: lang,
      receipt_language_2: null,
    })
    .eq('id', owner.branchId);
  return { owner, emp, stylist };
}

/** Loyalty on; two packages (one sold, one never sold) and one that stopped selling; two memberships with rules;
 *  customers with what they bought. */
async function seed(mode: 'gents' | 'ladies', owner: Owner, emp: string) {
  const n = NAMES[mode];
  const { data: svc } = await admin.from('services').select('id, price_minor').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
  const base = { business_id: owner.businessId, all_branches: true, branch_ids: [] };
  await rpc(owner, 'save_loyalty', {
    ...base,
    stamps_on: true, stamps_needed: 8, stamp_reward: 'free_service', stamp_reward_bps: null, stamp_expiry_months: 12, stamp_service_ids: [svc!.id],
    points_on: true, points_earn: 1, points_earn_minor: 100, points_reward_points: 100, points_reward_minor: 1000, points_min: 100, points_expiry_months: 12,
    free_reward_commission: 'none',
  });
  const pkg = await rpc<string>(owner, 'save_package', {
    ...base, name: n.pkg, price_minor: n.pkgPrice, valid_months: 6, shareable: true, items: [{ service_id: svc!.id, sessions: 10 }],
  });
  const { data: svc2 } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', n.pkg2Service).single();
  await rpc(owner, 'save_package', { ...base, name: n.pkg2, price_minor: n.pkg2Price, valid_months: null, shareable: false, items: [{ service_id: svc2!.id, sessions: 5 }] });
  const old = await rpc<string>(owner, 'save_package', { ...base, name: n.old, price_minor: n.pkgPrice, valid_months: 3, shareable: false, items: [{ service_id: svc!.id, sessions: 8 }] });
  await admin.from('packages').update({ status: 'deleted' }).eq('id', old);
  const plan = { ...base, value_per_visit_minor: null, percent_bps: null, all_services: false, service_ids: [svc!.id], grace_days: 3, carry_over: false };
  const mem = await rpc<string>(owner, 'save_membership', {
    ...plan, name: n.mem, monthly_price_minor: n.memPrice, benefit: 'visits', visits_per_month: 4,
    terms: 'One visit a day. Not shared. Pause up to 30 days a year.', min_months: 3, max_pause_days: 30,
  });
  await rpc(owner, 'save_membership', {
    ...plan, name: n.unl, monthly_price_minor: n.memPrice * 3, benefit: 'unlimited', visits_per_month: null, value_per_visit_minor: svc!.price_minor,
    daily_limit: 1, joining_fee_minor: 10_000, min_months: 6, max_pause_days: 30, terms: 'Not shared · one visit a day',
  });
  const sale = (lines: object[], customer: string, paid: number) =>
    rpc<{ sale_id: string }>(owner, 'create_sale', {
      branch_id: owner.branchId, client_ref: crypto.randomUUID(), customer_id: customer, employee_id: emp, lines,
      payments: paid ? [{ method: 'card', amount_minor: paid }] : [],
    });
  // Mariam: the membership (one visit used) and three stamps. Salma: a package and points, no membership (her card is
  // a loyalty card).
  const mariam = await customerRow(owner, 'Mariam Saleh', '+971 50 214 7788');
  await sale([{ kind: 'membership', membership_id: mem, qty: 1 }], mariam, n.memPrice);
  await sale([{ kind: 'service', service_id: svc!.id, qty: 1 }], mariam, svc!.price_minor as number);
  await rpc(owner, 'adjust_loyalty', { branch_id: owner.branchId, customer_id: mariam, kind: 'stamps', delta: 2, reason: 'Paper stamp card' });
  const salma = await customerRow(owner, 'Salma Idris', '+971 56 418 2093');
  await sale([{ kind: 'package', package_id: pkg, qty: 1 }], salma, n.pkgPrice);
  // Two customers with the same name, told apart by number and phone (H 28).
  await customerRow(owner, 'Fatima Ali', '+971 50 118 2290');
  await customerRow(owner, 'Fatima Ali', '+971 55 640 7713');
  // The Member badge in each colour (H 30): due soon, grace days, not paid (Paused), a travel pause (Paused Until).
  const ownMembership = async (customer: string) =>
    (await admin.from('customer_memberships').select('id').eq('customer_id', customer).single()).data!.id as string;
  const states: Record<string, string> = {};
  for (const [name, phone] of [['Huda Karim', '+971 55 380 1290'], ['Reem Nasser', '+971 52 907 6614'], ['Noor Haddad', '+971 56 771 0452'], ['Layla Aziz', '+971 50 336 9081']] as const) {
    states[name] = await customerRow(owner, name, phone);
    await sale([{ kind: 'membership', membership_id: mem, qty: 1 }], states[name]!, n.memPrice);
  }
  await dueIn(await ownMembership(states['Huda Karim']!), 4);
  await dueIn(await ownMembership(states['Reem Nasser']!), -1);
  await dueIn(await ownMembership(states['Noor Haddad']!), -5);
  await rpc(owner, 'pause_membership', { branch_id: owner.branchId, customer_membership_id: await ownMembership(states['Layla Aziz']!), days: 14, reason: 'Travelling home' });
  // Gift cards (Gift Cards page; Mariam's balance on her page and card): one partly used, one used up, one unnamed.
  const giftSale = async (amount: number, customer?: string) => {
    const { sale_id } = await rpc<{ sale_id: string }>(owner, 'create_sale', {
      branch_id: owner.branchId, client_ref: crypto.randomUUID(), ...(customer ? { customer_id: customer } : {}),
      lines: [{ kind: 'gift_card', unit_price_minor: amount, qty: 1 }], payments: [{ method: 'cash', amount_minor: amount }],
    });
    return (await admin.from('gift_cards').select('code').eq('sale_id', sale_id).single()).data!.code as string;
  };
  const useGift = (code: string, amount: number) =>
    rpc(owner, 'create_sale', {
      branch_id: owner.branchId, client_ref: crypto.randomUUID(), employee_id: emp,
      lines: [{ kind: 'service', service_id: svc!.id, qty: 1 }], gift_card: { code, amount_minor: amount },
      payments: amount < (svc!.price_minor as number) ? [{ method: 'card', amount_minor: (svc!.price_minor as number) - amount }] : [],
    });
  const partly = await giftSale(50_000, mariam);
  await useGift(partly, svc!.price_minor as number);
  const spent = await giftSale(svc!.price_minor as number, salma);
  await useGift(spent, svc!.price_minor as number);
  await giftSale(20_000);
  return {
    names: n, mariam, salma, states, partly, spent, serviceId: svc!.id as string,
    mariamNo: (await admin.from('customers').select('number').eq('id', mariam).single()).data!.number as number,
    mariamCard: await cardToken(owner, mariam), salmaCard: await cardToken(owner, salma),
  };
}

for (const lang of RUN_LANGS) {
  test(`Release 3.1, ${lang}`, async ({ browser, mode }) => {
    const money = (MONEY_LANGS as readonly string[]).includes(lang);
    test.skip(money && mode !== 'ladies', 'money once');
    const dir = `${OUT}/${mode}/${lang}`;
    const { owner, emp, stylist } = await newSalon(mode, lang);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai', reducedMotion: 'reduce' });
    const page = await context.newPage();
    await ownerOn(page, mode, owner.email, owner.password);
    await setLanguage(page, lang);

    // Nothing on sale yet: the empty states with an example and a big button.
    if (want('empty') && !money) {
      await atSizes(page, () => page.goto('/settings/packages').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'package-create-first'), dir, `packages-empty-${size}`);
      });
      await atSizes(page, () => page.goto('/settings/memberships').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'membership-create-first'), dir, `memberships-empty-${size}`);
      });
    }
    // A new salon: the one-time Home card, and the starter-services note with Got It (A, F).
    if (want('home'))
      await atSizes(page, () => page.goto('/').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'home-prepaid-tip'), dir, `home-tip-${size}`);
      });
    if (want('services'))
      await atSizes(page, () => page.goto('/services').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'services-starter-note'), dir, `services-starter-note-${size}`);
      });
    // More: Customers & Loyalty after Business.
    if (want('menus'))
      await atSizes(page, () => page.goto('/more').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'more-giftCards'), dir, `more-customers-loyalty-${size}`);
      });
    const s = { owner, ...(await seed(mode, owner, emp)) };
    const n = s.names;
    const svc = SERVICE[mode].name;
    // Money in Spanish, French and Portuguese: a gift card partly used, and Mariam's gift card balance.
    if (money) {
      await atSizes(page, () => page.goto('/gift-cards').then(() => undefined), async (size) => {
        if (size === '390') await shotOf(page, id(page, `gift-card-${s.partly}`), dir, `money-gift-card-${size}`);
      });
      await context.close();
      return;
    }

    // B and C: the lists, the form (picker, summary, validity, Save with the reason it's off), More Actions, delete
    // sheets for a package someone holds and one nobody bought, Stopped Selling with Sell Again.
    if (want('packages'))
      await atSizes(page, () => page.goto('/settings/packages').then(() => undefined), async (size) => {
        await shotOf(page, id(page, `package-row-${n.pkg}`), dir, `packages-list-${size}`);
        await shotOf(page, id(page, `package-row-${n.pkg2}`), dir, `packages-list-2-${size}`);
        await id(page, `package-more-${n.pkg}`).click();
        await shotOf(page, id(page, 'package-duplicate'), dir, `package-more-${size}`);
        await id(page, 'package-more-cancel').click();
        await id(page, `package-delete-${n.pkg}`).click();
        await shotOf(page, id(page, 'package-delete-text'), dir, `package-delete-held-${size}`);
        await id(page, 'package-delete-cancel').click();
        await id(page, `package-delete-${n.pkg2}`).click();
        await shotOf(page, id(page, 'package-delete-text'), dir, `package-delete-never-${size}`);
        await id(page, 'package-delete-cancel').click();
        await id(page, 'package-tab-stopped').click();
        await shotOf(page, id(page, `package-sell-again-${n.old}`), dir, `packages-stopped-${size}`);
        await id(page, 'package-tab-active').click();
        await id(page, `package-edit-${n.pkg}`).click();
        await shotOf(page, id(page, 'package-name'), dir, `package-form-${size}`);
        await shotOf(page, id(page, 'package-summary'), dir, `package-form-summary-${size}`);
        await shotOf(page, id(page, 'package-validity-6'), dir, `package-form-validity-${size}`);
        await id(page, 'package-name').fill('');
        await shotOf(page, id(page, 'package-why'), dir, `package-form-why-${size}`);
        await id(page, 'package-cancel').click();
      });
    if (want('memberships'))
      await atSizes(page, () => page.goto('/settings/memberships').then(() => undefined), async (size) => {
        await shotOf(page, id(page, `membership-row-${n.mem}`), dir, `memberships-list-${size}`);
        await shotOf(page, id(page, `membership-row-${n.unl}`), dir, `memberships-list-2-${size}`);
        // The 4-visit membership has the worked summary; Unlimited (no summary to work out) shows the visits-a-day rule.
        await id(page, `membership-edit-${n.mem}`).click();
        await shotOf(page, id(page, 'membership-name'), dir, `membership-form-${size}`);
        await shotOf(page, id(page, 'membership-summary'), dir, `membership-form-summary-${size}`);
        await shotOf(page, id(page, 'membership-terms'), dir, `membership-form-terms-${size}`);
        await id(page, 'membership-cancel').click();
        await id(page, `membership-edit-${n.unl}`).click();
        await shotOf(page, id(page, 'membership-daily-limit'), dir, `membership-form-rules-${size}`);
        await id(page, 'membership-cancel').click();
      });
    // D: about lines, the preview, the points rule in the salon's numbers with its example, 0.8 refused and why.
    if (want('loyalty'))
      await atSizes(page, () => page.goto('/settings/loyalty').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'loyalty-kind-both'), dir, `loyalty-kinds-${size}`);
        await shotOf(page, id(page, 'loyalty-preview'), dir, `loyalty-preview-${size}`);
        await id(page, 'loyalty-points-every').fill('200');
        await id(page, 'loyalty-points-earn').fill('200');
        await shotOf(page, id(page, 'loyalty-example'), dir, `loyalty-example-${size}`);
        await id(page, 'loyalty-points-earn').fill('0.8');
        await shotOf(page, id(page, 'loyalty-points-earn'), dir, `loyalty-wrong-number-${size}`);
        await shotOf(page, id(page, 'loyalty-save'), dir, `loyalty-save-off-${size}`);
      });

    // H 27–28, 30: the Customers list with numbers, phones and the Member badge in each colour; search by number.
    if (want('customers'))
      await atSizes(page, () => page.goto('/customers').then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'customer-Fatima Ali').first(), dir, `customers-list-${size}`);
        await shotOf(page, id(page, 'customer-Layla Aziz'), dir, `customers-list-badges-${size}`);
        await id(page, 'customers-search').fill(`C-${String(s.mariamNo).padStart(4, '0')}`);
        await shotOf(page, id(page, 'customer-Mariam Saleh'), dir, `customers-search-number-${size}`);
      });
    if (want('same-phone'))
      await atSizes(page, () => page.goto('/customers/form').then(() => undefined), async (size) => {
        await id(page, 'field-name').fill('Mariam S.');
        await id(page, 'field-phone').fill('050 214 7788');
        await shotOf(page, id(page, 'phone-taken'), dir, `same-phone-${size}`);
      });
    // The Member badge in each state: in words when not Active (owner, 20 Dec 2026), on the list and the page's top.
    if (want('badges'))
      for (const [name, file] of [['Huda Karim', 'due-soon'], ['Reem Nasser', 'grace'], ['Noor Haddad', 'paused'], ['Layla Aziz', 'paused-until']] as const) {
        await atSizes(page, () => page.goto('/customers').then(() => undefined), async (size) => {
          await shotOf(page, id(page, `customer-${name}`), dir, `badge-${file}-list-${size}`);
        });
        await atSizes(page, () => page.goto(`/customers/${s.states[name]}`).then(() => undefined), async (size) => {
          await shotOf(page, id(page, 'customer-number'), dir, `badge-${file}-top-${size}`);
        });
      }
    // E, H 32: Mariam's page: number and badge, Sell buttons, bars, the membership's details, Pause, gift card balance.
    if (want('customer-page'))
      await atSizes(page, () => page.goto(`/customers/${s.mariam}`).then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'customer-number'), dir, `customer-page-top-${size}`);
        await shotOf(page, id(page, 'customer-sell-package'), dir, `customer-page-sell-${size}`);
        await shotOf(page, id(page, `customer-membership-${n.mem}`), dir, `customer-page-membership-${size}`);
        await shotOf(page, id(page, `membership-details-${n.mem}`), dir, `customer-page-details-${size}`);
        await shotOf(page, id(page, 'customer-gift-balance'), dir, `customer-page-gift-${size}`);
        await id(page, 'membership-pause').click();
        await id(page, 'pause-days').fill('10');
        await shotOf(page, id(page, 'pause-new-due'), dir, `customer-page-pause-${size}`);
      });
    // The Gift Cards page: Active with uses and receipt links, Used Up, search.
    if (want('gift-cards'))
      await atSizes(page, () => page.goto('/gift-cards').then(() => undefined), async (size) => {
        await shotOf(page, id(page, `gift-card-${s.partly}`), dir, `gift-cards-${size}`);
        await id(page, `gift-card-uses-${s.partly}`).click();
        await shotOf(page, id(page, `gift-card-history-${s.partly}`), dir, `gift-cards-uses-${size}`);
        await id(page, 'gift-cards-tab-usedUp').click();
        await shotOf(page, id(page, `gift-card-${s.spent}`), dir, `gift-cards-used-up-${size}`);
        await id(page, 'gift-cards-tab-active').click();
        await id(page, 'gift-cards-search').fill('zzzz');
        await expect(id(page, `gift-card-${s.partly}`)).toHaveCount(0);
        await shotOf(page, id(page, 'gift-cards-search'), dir, `gift-cards-no-match-${size}`);
      });
    // F: Earns Stamps on the service form; Delete for a service in use says why and offers Archive.
    if (want('services'))
      await atSizes(page, () => page.goto(`/services/form?id=${s.serviceId}`).then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'service-earns-stamps'), dir, `service-earns-stamps-${size}`);
        await id(page, 'service-delete').click();
        await id(page, 'service-delete-confirm').click();
        await shotOf(page, id(page, 'service-delete-archive'), dir, `service-delete-in-use-${size}`);
      });

    // H 27 (migration 175): a stylist's queue row and My Clients list with the customer's number.
    if (want('stylist')) {
      await rpc(owner, 'create_appointment', {
        branch_id: owner.branchId, kind: 'walk_in', customer_id: s.mariam, employee_id: emp, service_ids: [s.serviceId],
      });
      const staffContext = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai', reducedMotion: 'reduce' });
      const staffPage = await staffContext.newPage();
      await staffOn(staffPage, mode, owner.code, stylist.username, stylist.password);
      await setLanguage(staffPage, lang);
      await atSizes(staffPage, () => tab(staffPage, 'queue'), async (size) => {
        await shotOf(staffPage, idStarts(staffPage, 'queue-row-').first(), dir, `stylist-queue-${size}`);
      });
      await atSizes(staffPage, () => staffPage.goto('/customers').then(() => undefined), async (size) => {
        await shotOf(staffPage, id(staffPage, 'customer-Mariam Saleh'), dir, `stylist-my-clients-${size}`);
      });
      await staffContext.close();
    }

    // The card's buttons on her page; the WhatsApp message; then the printable card (window.print stubbed: the page
    // is drawn as the printer gets it, and saved as a PDF of 85.6 × 54 mm).
    if (want('card'))
      await atSizes(page, () => page.goto(`/customers/${s.mariam}`).then(() => undefined), async (size) => {
        await shotOf(page, id(page, 'customer-card-panel'), dir, `customer-card-panel-${size}`);
        if (size !== '390') return;
        await page.context().route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/plain', body: 'WhatsApp' }));
        const [popup] = await Promise.all([page.waitForEvent('popup'), id(page, 'customer-card-send').click()]);
        await popup.waitForLoadState();
        writeFileSync(`${dir}/card-whatsapp.txt`, new URL(popup.url()).searchParams.get('text') ?? '');
        await popup.close();
      });
    if (want('card-pdf')) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/customers/${s.mariam}`);
      await page.evaluate(() => {
        window.print = () => undefined;
      });
      await id(page, 'customer-card-print').click();
      await expect(page.locator('[data-printout]')).toHaveCount(1, { timeout: 15_000 });
      await page.emulateMedia({ media: 'print' });
      await page.setViewportSize({ width: 324, height: 408 });
      await settle(page);
      mkdirSync(dir, { recursive: true });
      await page.screenshot({ path: `${dir}/card-pdf.jpg`, type: 'jpeg', quality: 86, fullPage: true });
      await page.pdf({ path: `${dir}/card.pdf`, preferCSSPageSize: true, printBackground: true });
      const pdf = readFileSync(`${dir}/card.pdf`, 'latin1');
      const boxes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((m) => `${m[1]} × ${m[2]} pt`);
      writeFileSync(`${dir}/card-pdf.txt`, `pages: ${boxes.length}\n${boxes.join('\n')}\n(85.6 × 54 mm = 242.6 × 153.1 pt)\n`);
      await page.emulateMedia({ media: 'screen' });
    }

    // The customer's own card: with a membership (Mariam) and without (Salma: a loyalty card), in the salon's language.
    if (want('card')) {
      const visitor = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'Asia/Dubai', reducedMotion: 'reduce' });
      const customer = await visitor.newPage();
      for (const [token, file] of [[s.mariamCard, 'card-member'], [s.salmaCard, 'card-loyalty']] as const)
        await atSizes(customer, () => customer.goto(`/card/${token}`).then(() => undefined), async (size) => {
          await shotOf(customer, id(customer, 'member-card'), dir, `${file}-${size}`);
          await shotOf(customer, id(customer, 'member-card-qr'), dir, `${file}-qr-${size}`);
        });
      // An old link after New Card Link.
      await atSizes(customer, () => customer.goto('/card/AAAAAAAAAAAAAAAAAAAAAAAA').then(() => undefined), async (size) => {
        await shotOf(customer, id(customer, 'member-card-gone'), dir, `card-gone-${size}`);
      });
      await visitor.close();
    }
    await context.close();
  });
}

// The website's price calculator with 3 branches (one look: the website has one).
test.describe('website', () => {
  let dist = '';
  let server: ChildProcess | null = null;
  let site = '';
  test.beforeAll(async ({ mode }, info) => {
    test.skip(mode !== 'ladies' || !want('calculator'), 'the website once');
    dist = mkdtempSync(join(tmpdir(), 'saloqo-site-'));
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title>');
    execFileSync('node', ['scripts/site/build.mjs', dist], { stdio: 'pipe' });
    const port = 8390 + info.workerIndex;
    site = `http://127.0.0.1:${port}`;
    server = spawn('node', ['scripts/serve-web.mjs', String(port), dist], { stdio: 'pipe' });
    await new Promise<void>((done) => server!.stdout!.once('data', () => done()));
  });
  test.afterAll(() => {
    server?.kill();
    if (dist) rmSync(dist, { recursive: true, force: true });
  });
  for (const lang of LANGS)
    test(`calculator, ${lang}`, async ({ page }) => {
      const dir = `${OUT}/site/${lang}`;
      await page.route('**/api/geo', (route) => route.fulfill({ json: { country: 'FR' } }));
      for (const size of SIZES) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(`${site}/${lang === 'en' ? '' : lang}`);
        await page.selectOption('[data-calc="branches"]', '3');
        await page.selectOption('[data-calc-people="1"]', '6');
        await page.selectOption('[data-calc-people="2"]', '4');
        await page.selectOption('[data-calc-people="3"]', '3');
        await page.selectOption('[data-calc="months"]', '1');
        // The sticky top bar and the WhatsApp button would be stitched over a form taller than the screen.
        await page.addStyleTag({ content: '.site-header{position:static!important}.wa-round.floating{display:none!important}' });
        const form = page.locator('[data-calc-form]');
        await form.scrollIntoViewIfNeeded();
        await page.waitForTimeout(400);
        mkdirSync(dir, { recursive: true });
        await form.screenshot({ path: `${dir}/calculator-${size.name}.jpg`, type: 'jpeg', quality: 80 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
      }
    });
});
