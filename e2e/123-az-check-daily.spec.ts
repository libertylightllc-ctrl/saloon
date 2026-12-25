/**
 * The A–Z check of 25 Dec 2026, points 5 to 8: New Bill and Review say what they open; services in groups with a search
 * in every form; the public page names no open days until hours are set; Start shows at once, once, and goes back when
 * it could not be saved; one look for phone numbers.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { petSalon } from './support/petSalon';
import { id, idStarts, ownerOn, tab, text } from './support/ui';

test.use({ viewport: { width: 375, height: 812 } });

/** More services than fit a short list, in one more category. */
async function manyServices(owner: Owner) {
  const { data: category, error } = await admin.from('service_categories').insert({ business_id: owner.businessId, name: 'Extras' }).select('id').single();
  if (error) throw error;
  const { error: added } = await admin
    .from('services')
    .insert(Array.from({ length: 10 }, (_, i) => ({ business_id: owner.businessId, category_id: category.id, name: `Extra ${i + 1}`, price_minor: 1_000 + i * 100, duration_min: 15 })));
  if (added) throw added;
}

async function walkIn(owner: Owner, service: string, guest: string): Promise<string> {
  const { data: svc } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', service).single();
  const { data, error } = await owner.client.rpc('create_appointment', { p: { branch_id: owner.branchId, kind: 'walk_in', guest_name: guest, service_ids: [svc!.id] } });
  if (error) throw error;
  return data as string;
}

/** Holds a database call back until `go` is called; `fail` answers it without doing it. */
async function hold(page: Page, fn: string) {
  let calls = 0;
  let go: (fail: boolean) => void = () => {};
  const asked = new Promise<boolean>((done) => (go = done));
  await page.route(`**/rest/v1/rpc/${fn}`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.continue();
    calls += 1;
    if (await asked) return route.abort('internetdisconnected');
    return route.continue();
  });
  return { calls: () => calls, go: (fail = false) => go(fail) };
}

test('New Bill opens a new bill, and Home’s stock line is a Review', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'attention-low-stock-action')).toHaveText('Review');
  await tab(page, 'more');
  await id(page, 'more-inventory').click();
  await expect(id(page, 'inventory-order')).toHaveText('New Bill');
  await id(page, 'inventory-order').click();
  await expect(page).toHaveURL(/\/purchases\/new$/);
  await expect(text(page, 'New Bill').first()).toBeVisible();
});

test('services come in their groups with a search: a booking, a walk-in and the public page', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await manyServices(owner);
  const svc = SERVICE[mode].name;
  await ownerOn(page, mode, owner.email, owner.password);
  for (const kind of ['booking', 'walk_in']) {
    await page.goto(`/appointment/new?kind=${kind}`);
    await expect(id(page, `pick-service-${svc}`)).toBeVisible({ timeout: 30_000 });
    await expect(text(page, 'Extras', true)).toBeVisible();
    await id(page, `pick-service-${svc}`).click();
    await id(page, 'pick-service-search').fill('extra 7');
    await expect(id(page, 'pick-service-Extra 7')).toBeVisible();
    await expect(id(page, 'pick-service-Extra 1')).toHaveCount(0);
    // What is chosen already stays in sight and can still be taken off.
    await expect(id(page, `pick-service-${svc}`)).toHaveAttribute('aria-pressed', 'true');
    await id(page, 'pick-service-search').fill('zzz');
    await expect(id(page, 'pick-service-no-match')).toBeVisible();
  }
  const { data: slug, error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  if (error) throw error;
  await page.goto(`/b/${slug as string}`);
  await expect(id(page, `booking-service-${svc}`)).toBeVisible({ timeout: 30_000 });
  await id(page, 'booking-service-search').fill('extra 7');
  await expect(idStarts(page, 'booking-service-Extra')).toHaveCount(1);
});

test('a pet’s services come in their groups with a search', async ({ page, mode }) => {
  test.skip(mode === 'ladies', 'one salon type: pets');
  const s = await petSalon();
  await manyServices(s.owner);
  await ownerOn(page, 'pets', s.owner.email, s.owner.password);
  await page.goto('/appointment/new?kind=booking');
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Haddad').click();
  await id(page, 'visit-pick-Max').click();
  await expect(id(page, 'visit-service-Max-Extra 3')).toBeVisible();
  await id(page, 'visit-service-Max-search').fill('nail');
  await expect(id(page, 'visit-service-Max-Nail Trim')).toBeVisible();
  await expect(id(page, 'visit-service-Max-Full Groom')).toHaveCount(0);
});

test('the public page names no open days until the hours are set; the owner is reminded', async ({ page, mode, device }) => {
  const owner = await createOwner(mode);
  const { data: slug, error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  if (error) throw error;
  const visitor = await device();
  await visitor.goto(`/b/${slug as string}`);
  await expect(id(visitor, 'booking-salon')).toBeVisible({ timeout: 30_000 });
  await expect(id(visitor, 'booking-open-days')).toHaveCount(0);
  await expect(text(visitor, /every day/i)).toHaveCount(0);
  // Booking still works, at the usual times.
  await id(visitor, `booking-service-${SERVICE[mode].name}`).click();
  await id(visitor, `booking-day-${dubaiDate(2)}`).click();
  await expect(id(visitor, 'booking-time-09:00')).toBeVisible();

  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'home-hours-missing')).toContainText(/9:00 AM.*11:30 PM/);
  const week = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, hours: [['10:00', '20:00']] }));
  expect((await owner.client.rpc('set_week_hours', { p_branch: owner.branchId, p_days: week })).error).toBeNull();
  await page.reload();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'attention-low-stock')).toBeVisible();
  await expect(id(page, 'home-hours-missing')).toHaveCount(0);
  await visitor.reload();
  await expect(id(visitor, 'booking-open-days')).toContainText('Open every day', { timeout: 30_000 });
});

test('Start shows at once and is sent once; the next button waits until it is saved', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const visit = await walkIn(owner, SERVICE[mode].name, 'Karim Walk');
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'queue');
  const start = await hold(page, 'start_service');
  await id(page, `queue-start-${visit}`).dblclick();
  // The server has not answered yet.
  await expect(id(page, `queue-row-${visit}`)).toContainText('In Progress', { timeout: 1_500 });
  await expect(id(page, `queue-complete-${visit}`)).toBeDisabled();
  await expect(page).toHaveURL(/\/queue/);
  start.go();
  await expect(id(page, `queue-complete-${visit}`)).toBeEnabled();
  expect(start.calls()).toBe(1);
  const { data } = await admin.from('appointments').select('status').eq('id', visit).single();
  expect(data!.status).toBe('in_progress');
});

test('Start that could not be saved goes back and says why; the next tap works', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const visit = await walkIn(owner, SERVICE[mode].name, 'Karim Walk');
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'queue');
  const start = await hold(page, 'start_service');
  await id(page, `queue-start-${visit}`).click();
  await expect(id(page, `queue-complete-${visit}`)).toBeVisible();
  start.go(true);
  await expect(id(page, `queue-start-${visit}`)).toBeVisible();
  await expect(id(page, `queue-row-${visit}`)).toContainText('Waiting');
  await expect(text(page, /internet|connection/i).first()).toBeVisible();
  await page.unroute('**/rest/v1/rpc/start_service');
  await id(page, `queue-start-${visit}`).click();
  await expect(id(page, `queue-complete-${visit}`)).toBeEnabled();
});

test('phone numbers have one look however they were typed', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const typed = { Amal: '+971501234567', Badr: '00971 50 123 4568', Dana: '050-123-4569' };
  for (const [name, phone] of Object.entries(typed)) {
    const { error } = await admin.from('customers').insert({ business_id: owner.businessId, name, phone });
    if (error) throw error;
  }
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'customers');
  await expect(id(page, 'customer-Amal')).toContainText('+971 50 123 4567');
  await expect(id(page, 'customer-Badr')).toContainText('+971 50 123 4568');
  await expect(id(page, 'customer-Dana')).toContainText('+971 50 123 4569');
  await id(page, 'customer-Amal').click();
  await expect(text(page, '+971 50 123 4567').first()).toBeVisible();
});
