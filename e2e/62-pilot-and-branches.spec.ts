/**
 * The pilot and branches (full update, Phase 6): a salon applies for the pilot (as the website's form does); the
 * platform owner approves it in the console and gets a one-use code with a WhatsApp message ready; the owner types
 * the code in Plan & billing and the new salon is a pilot salon. An owner adds a branch — its price shown first, nothing
 * charged — opens it (the whole app follows), and the plan's bill counts each branch.
 */
import { createClient } from '@supabase/supabase-js';

import { admin, createOwner, makePlatformAdmin } from './support/api';
import { ANON_KEY, SUPABASE_URL, uid } from './support/env';
import { expect, test } from './support/fixtures';
import { consoleTab, field, id, moreHolds, openMore, ownerOn, tab, text } from './support/ui';

test('a pilot application is approved with a code; the owner signs up with it and the salon is a pilot salon', async ({ page, mode, device }) => {
  const salon = `Pilot Salon ${uid().slice(-5)}`;
  // Each run applies from an address of its own (the form allows 3 an hour from one address).
  const address = `198.51.100.${Math.floor(Math.random() * 250) + 1}, 10.${Date.now() % 250}.0.1`;
  const visitor = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false }, global: { headers: { 'x-forwarded-for': address } } });
  const { data: applied, error } = await visitor.rpc('apply_for_pilot', {
    p: { name: 'Mariam', salon_name: salon, emirate: 'dubai', area: 'Al Wasl', salon_type: 'ladies', staff_count: 6,
         whatsapp: '+971501234567', language: 'en', whatsapp_ok: true },
  });
  expect(error).toBeNull();
  expect(applied).toMatchObject({ ok: true });

  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await device();
  await ownerOn(office, mode, platform.email, platform.password);

  // A new application shows on the bell (with a row first in the list that opens Pilot) and on More's "Platform
  // console" (owner's fix list A1). Other tests may apply at the same time, so the counts are "at least one".
  await expect(id(office, 'home-bell')).toHaveAccessibleName(/[1-9]\d* unread/);
  await office.goto('/more');
  await expect(id(office, 'more-settings-badge')).toHaveText(/^([1-9]|9\+)$/);
  await moreHolds(office, 'admin');
  await expect(id(office, 'more-admin-badge')).toHaveText(/^([1-9]|9\+)$/);
  await office.goto('/notifications');
  await id(office, 'notification-pilot-new').click();
  await expect(office).toHaveURL(/\/console\?tab=pilot/);
  // The tab and the browser tab count them; the Overview card links to them.
  await expect(id(office, 'console-tab-pilot-badge')).toHaveText(/^([1-9]|9\+)$/);
  await expect(office).toHaveTitle(/^\(\d+\) Platform Console$/);
  await consoleTab(office, 'overview');
  await id(office, 'console-pilot-review').click();
  await expect(id(office, `pilot-app-${salon}`)).toContainText('Salon: ' + salon + ' · Owner: Mariam');
  await expect(id(office, `pilot-app-${salon}`)).toContainText("Women's Beauty Parlour");
  await id(office, `pilot-approve-${salon}`).click();
  const message = id(office, 'console-pilot-message');
  await expect(message).toContainText('welcome to the Saloqo pilot');
  const code = /PILOT-[A-Z0-9]+/.exec((await message.innerText()) ?? '')![0];
  await expect(id(office, `pilot-app-${salon}`)).toContainText('Approved');
  // Approved: the counts go down with it (to what is still New, if other tests applied meanwhile).
  await expect(async () => {
    const { count } = await admin.from('pilot_applications').select('id', { count: 'exact', head: true }).eq('status', 'new');
    // A red badge on the tab, "9+" above nine (pending work of 28 Nov, 1.2).
    const badge = id(office, 'console-tab-pilot-badge');
    if (count) await expect(badge).toHaveText(count > 9 ? '9+' : String(count), { timeout: 2_000 });
    else await expect(badge).toHaveCount(0, { timeout: 2_000 });
    // The browser tab also counts support conversations waiting for a person (console Part E2), which other tests leave.
    const { count: waiting } = await admin.from('support_threads').select('id', { count: 'exact', head: true }).eq('stage', 'waiting_team');
    // And the Console alerts on the bell (29 Dec 2026): other tests make new salons meanwhile.
    const bell = Number(/\d+/.exec((await id(office, 'console-bell').getAttribute('aria-label')) ?? '')?.[0] ?? 0);
    const pending = (count ?? 0) + (waiting ?? 0) + bell;
    await expect(office).toHaveTitle(pending ? `(${pending}) Platform Console` : 'Platform Console', { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  // The owner signs up (no pilot code there any more: owner, 31 Dec 2026) and sets up the salon.
  const email = `pilot-${uid()}@e2e.test`;
  await page.goto('/sign-up');
  await field(page, 'name').fill('Mariam');
  await field(page, 'email').fill(email);
  await field(page, 'password').fill('Owner1234!');
  await expect(page.getByText('Pilot Code')).toHaveCount(0);
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  // No type picked on the home page: none is chosen for the owner (owner's fix list C3), and setup asks for one.
  for (const type of ['gents', 'ladies', 'unisex', 'wellness']) await expect(id(page, `setup-mode-${type}`)).toHaveAttribute('aria-checked', 'false');
  await id(page, 'setup-next').click();
  await expect(id(page, 'setup-mode-error')).toHaveText('Choose your salon type to go on.');
  await id(page, `setup-mode-${mode}`).click();
  await expect(id(page, 'setup-mode-error')).toHaveCount(0);
  await id(page, 'setup-next').click();
  await field(page, 'businessName').fill(salon);
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // country: UAE
  await field(page, 'branchName').fill('Al Wasl');
  await id(page, 'setup-next').click();
  await id(page, 'setup-next').click(); // create
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  // The code is typed in Plan & billing.
  await page.goto('/plan');
  await id(page, 'plan-pilot-open').click();
  await id(page, 'plan-pilot-code').fill(code.toLowerCase());
  await id(page, 'plan-pilot-use').click();
  await expect(id(page, 'plan-status-line')).toContainText('Pilot salon · free until');
  const { data: biz } = await admin.from('businesses').select('id').eq('name', salon).single();
  const { data: sub } = await admin.from('subscriptions').select('access_type, pilot_code').eq('business_id', biz!.id).single();
  expect(sub).toMatchObject({ access_type: 'pilot', pilot_code: code });
  // A test salon takes no pilot place (20 in all): without this, runs fill the pilot and the website closes it.
  const marked = await admin.from('test_salons').upsert({ business_id: biz!.id, test: true });
  if (marked.error) throw marked.error;
});

test('an owner adds a branch (its price first, nothing charged), opens it, and the bill counts each branch', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'branches');
  await id(page, 'branch-add').click();
  await id(page, 'branch-new-name').fill('Marina');
  await id(page, 'branch-new-address').fill('Dubai Marina');
  await expect(id(page, 'branch-new-price')).toContainText('This branch adds AED 50.00 a month');
  await expect(id(page, 'branch-new-price')).toContainText('Nothing is charged now');
  await id(page, 'branch-new-save').click();
  await expect(text(page, 'Added Marina')).toBeVisible();
  await expect(id(page, 'branch-Marina')).toBeVisible();

  // The plan's bill: one line per branch; the owner counts once, at the first branch.
  await page.goto('/plan');
  await expect(id(page, 'plan-branch-Marina')).toContainText('0 people sign in here');
  await expect(id(page, 'plan-price')).toHaveText('AED 100.00');

  // Opening the new branch: the whole app follows (Home names it).
  await page.goto('/settings/branches');
  await id(page, 'branch-open-Marina').click();
  await expect(id(page, 'tab-index')).toBeVisible();
  await expect(text(page, /Marina ·/)).toBeVisible();
  const { data: member } = await admin.from('members').select('default_branch_id').eq('business_id', owner.businessId).eq('role', 'owner').single();
  const { data: marina } = await admin.from('branches').select('id').eq('business_id', owner.businessId).eq('name', 'Marina').single();
  expect(member!.default_branch_id).toBe(marina!.id);
});
