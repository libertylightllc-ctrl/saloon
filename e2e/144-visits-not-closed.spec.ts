/**
 * Old visits nobody finished (owner's answers, 28 Dec 2026): "Upcoming" is only what is still to come, "Not Closed" has the
 * right buttons for each login, nothing closes by itself, and an old booking never stops a new one online.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { id, ownerOn, staffOn, tab } from './support/ui';

test.use({ viewport: { width: 390, height: 844 } });

/** With E2E_SHOTS=1: a phone and a computer picture for the owner's review. */
async function shots(page: Page, name: string) {
  if (process.env.E2E_SHOTS !== '1') return;
  const was = page.viewportSize()!;
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `e2e-results/shots/old-${name}-${test.info().project.name}-${width}.png` });
  }
  await page.setViewportSize(was);
}

const OLD = 5;
interface More { status?: string; source?: string; employee_id?: string | null; customer_id?: string | null; days?: number; hour?: number }
async function visit(s: Salon7, customer_name: string, more: More = {}) {
  const { days = -OLD, hour = 11, ...rest } = more;
  const day = dubaiDate(days);
  const row = ok(
    await admin
      .from('appointments')
      .insert({
        business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name, employee_id: s.saraId, status: 'booked', source: 'app',
        scheduled_at: `${day}T${hour}:00:00+04:00`, business_date: day, duration_min: 60, ...rest,
      })
      .select('id, booking_token')
      .single(),
  ) as unknown as { id: string; booking_token: string };
  ok(await admin.from('appointment_services').insert({ appointment_id: row.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }).select('id'));
  return row;
}
const customer = async (s: Salon7, name: string, phone: string) =>
  ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name, phone }).select('id').single())!.id as string;
const row = async (visitId: string) => ok(await admin.from('appointments').select('status, cancel_reason, sale_id, completed_at').eq('id', visitId).single())!;
const noShows = async (c: string) => ok(await admin.from('customers').select('no_show_count').eq('id', c).single())!.no_show_count as number;

test('the owner sees them on Home and closes each one', async ({ page, mode }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const rana = await customer(s, 'Rana', '+971500000101');
  const missed = await visit(s, 'Rana', { customer_id: rana });
  const wrong = await visit(s, 'Rana', { customer_id: rana, hour: 13, source: 'phone' });
  const walkIn = await visit(s, 'Omar', { source: 'walk_in', status: 'waiting', hour: 15 });
  await visit(s, 'Lina', { days: 0, hour: 9 });
  await visit(s, 'Maya', { days: 1 });

  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await expect(id(page, 'attention-visits-not-closed')).toContainText('Visits Not Closed: 3');
  await id(page, 'attention-visits-not-closed-action').click();
  await expect(id(page, 'not-closed')).toContainText('Not Closed (3)');
  await shots(page, 'queue');
  await expect(id(page, `not-closed-${walkIn.id}`)).toContainText('Omar');
  await expect(id(page, `close-noShow-${walkIn.id}`)).toHaveCount(0);
  await expect(id(page, `close-cancel-${walkIn.id}`)).toHaveCount(0);

  await id(page, `close-left-${walkIn.id}`).click();
  await expect(id(page, 'close-hint')).toContainText('does not count as a no-show');
  await id(page, 'close-confirm').click();
  await expect.poll(async () => (await row(walkIn.id)).status).toBe('cancelled');
  expect((await row(walkIn.id)).cancel_reason).toBe('Left');

  await id(page, `close-cancel-${wrong.id}`).click();
  await expect(id(page, 'close-confirm')).toBeDisabled();
  await id(page, 'close-reason').fill('Booked twice');
  await id(page, 'close-confirm').click();
  await expect.poll(async () => (await row(wrong.id)).status).toBe('cancelled');
  expect(await noShows(rana)).toBe(0);

  await id(page, `close-noShow-${missed.id}`).click();
  await expect(id(page, 'close-hint')).toHaveText('This counts as a no-show for this customer.');
  expect((await row(missed.id)).status).toBe('booked');
  await id(page, 'close-confirm').click();
  await expect.poll(async () => (await row(missed.id)).status).toBe('no_show');
  expect(await noShows(rana)).toBe(1);
  await expect(id(page, 'not-closed')).toHaveCount(0);
});

test('Upcoming is only what is still to come, and the bill opens from Not Closed', async ({ page, mode }) => {
  const s = await salon7(mode);
  const rana = await customer(s, 'Rana', '+971500000102');
  const old = await visit(s, 'Rana', { customer_id: rana });
  await visit(s, 'Rana', { customer_id: rana, days: 1 });
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${rana}`);
  await expect(id(page, `not-closed-${old.id}`)).toBeVisible();
  await expect(id(page, `close-noShow-${old.id}`)).toBeVisible();
  await expect(id(page, 'customer-coming')).toHaveCount(1);
  await expectFits(page, 'customer with an old visit');
  await id(page, `close-bill-${old.id}`).click();
  await expect(page).toHaveURL(new RegExp(`/sale\\?.*appointment=${old.id}`));
  await expect(page.getByText(s.service).filter({ visible: true }).first()).toBeVisible();
  expect((await row(old.id)).status).toBe('booked');
});

test('the front desk closes them; a stylist sees only their own', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  const rule = await s.owner.client.rpc('update_branch', { p_branch: s.owner.branchId, p: { settings: { staff_can_sell: true } } });
  if (rule.error) throw rule.error;
  const mine = await visit(s, 'Rana');
  const other = await visit(s, 'Omar', { employee_id: s.adamId, hour: 13 });
  const nobody = await visit(s, 'Lina', { employee_id: null, hour: 15 });
  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await tab(page, 'queue');
  await id(page, 'queue-view-list').click();
  await expect(id(page, 'not-closed')).toContainText('Not Closed (3)');
  for (const v of [mine, other, nobody]) await expect(id(page, `close-noShow-${v.id}`)).toBeVisible();
  const phone = await device();
  await staffOn(phone, mode, s.owner.code, s.sara.username, s.sara.password);
  await tab(phone, 'queue');
  await id(phone, 'queue-view-list').click();
  await expect(id(phone, `close-bill-${mine.id}`)).toBeVisible();
  await expect(id(phone, `not-closed-${other.id}`)).toHaveCount(0);
  await expect(id(phone, `not-closed-${nobody.id}`)).toHaveCount(0);
  await expect(id(phone, `close-noShow-${mine.id}`)).toHaveCount(0);
});

test('the booking link says the visit has passed, and old bookings do not stop a new one', async ({ page, mode }) => {
  const s = await salon7(mode);
  const phone = '+971500000103';
  const rana = await customer(s, 'Rana', phone);
  const old = await visit(s, 'Rana', { customer_id: rana });
  for (const days of [-6, -7, -8]) await visit(s, 'Rana', { customer_id: rana, days });
  await page.goto(`/booking/${old.booking_token}`);
  await expect(id(page, 'my-booking-status')).toHaveText('This Visit Has Passed');
  await expect(id(page, 'my-booking-passed')).toBeVisible();
  await expect(id(page, 'booking-again')).toBeVisible();
  await expect(id(page, 'booking-cancel')).toHaveCount(0);
  await expect(id(page, 'booking-too-late')).toHaveCount(0);
  await expectFits(page, 'a passed booking');
  const made = await admin.rpc('public_book', {
    p: { slug: s.slug, service_ids: [s.serviceId], employee_id: s.saraId, starts_at: `${dubaiDate(2)}T14:00:00+04:00`, name: 'Rana', phone, language: 'en' },
  });
  expect(made.error?.message ?? null).toBeNull();
});

test('Completed, No Bill: only the owner and managers, with a reason; on the day of the visit, never a sale', async ({ page, mode, device }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const rana = await customer(s, 'Rana', '+971500000104');
  const old = await visit(s, 'Rana', { customer_id: rana });
  const front = await device();
  await staffOn(front, mode, s.owner.code, s.front.username, s.front.password);
  await tab(front, 'queue');
  await id(front, 'queue-view-list').click();
  await expect(id(front, `close-bill-${old.id}`)).toBeVisible();
  await expect(id(front, `close-noBill-${old.id}`)).toHaveCount(0);

  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${rana}`);
  await id(page, `close-noBill-${old.id}`).click();
  await expect(id(page, 'close-hint')).toContainText('not a sale');
  await expect(id(page, 'close-confirm')).toBeDisabled();
  // A visit that was paid: the way to its bill is in the same window.
  await expect(id(page, 'close-paid')).toContainText('Did the customer pay?');
  await expectFits(page, 'completed, no bill');
  await id(page, 'close-make-bill').click();
  await expect(page).toHaveURL(/sale/);
  expect((await row(old.id)).status).not.toBe('completed');
  await page.goto(`/customers/${rana}`);
  await id(page, `close-noBill-${old.id}`).click();
  await id(page, 'close-reason').fill('Free correction of the last haircut');
  await shots(page, 'no-bill');
  await id(page, 'close-confirm').click();
  await expect.poll(async () => (await row(old.id)).status).toBe('completed');
  const now = await row(old.id);
  expect(now.sale_id).toBeNull();
  expect(now.completed_at!.slice(0, 10)).toBe(dubaiDate(-OLD));
  await expect(id(page, 'customer-no-bill')).toContainText(s.service);
  await expect(id(page, 'customer-visits')).toContainText('1');
  await expect(page.getByText('No visits yet.')).toHaveCount(0);
  await expectFits(page, 'customer with a visit without a bill');
  await id(page, 'customer-no-bill').scrollIntoViewIfNeeded();
  await shots(page, 'customer');
  const sales = ok(await admin.from('sales').select('id').eq('business_id', s.owner.businessId))!;
  expect(sales).toHaveLength(0);
  // The owner sees how many in the month of the visit, and the reason in the history.
  await page.goto('/reports?type=monthly');
  if (dubaiDate(-OLD).slice(0, 7) !== dubaiDate(0).slice(0, 7)) await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(id(page, 'report-kpi-noBill')).toContainText('1', { timeout: 30_000 });
  await expectFits(page, 'monthly report with a visit without a bill');
  await id(page, 'report-kpi-noBill').scrollIntoViewIfNeeded();
  await shots(page, 'report');
  await page.goto('/accounts?tab=history');
  await expect(page.getByText(/Free correction of the last haircut/).first()).toBeVisible({ timeout: 30_000 });
});

test('a no-show is undone on a later day by the owner, with a reason', async ({ page, mode }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const rana = await customer(s, 'Rana', '+971500000105');
  const old = await visit(s, 'Rana', { customer_id: rana });
  const missed = await s.owner.client.rpc('mark_no_show', { p_id: old.id });
  expect(missed.error?.message ?? null).toBeNull();
  expect(await noShows(rana)).toBe(1);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${rana}`);
  await id(page, `undo-no-show-${old.id}`).click();
  await expect(id(page, 'undo-no-show-confirm')).toBeDisabled();
  await id(page, 'undo-no-show-reason').fill('Rana was here');
  await expectFits(page, 'undo a no-show');
  await shots(page, 'undo');
  await id(page, 'undo-no-show-confirm').click();
  await expect.poll(() => noShows(rana)).toBe(0);
  await expect(id(page, `not-closed-${old.id}`)).toBeVisible();
  await expect(id(page, 'customer-old-no-shows')).toHaveCount(0);
});

test('the bill of an old visit is dated today and shows the day of the visit', async ({ page, mode }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const old = await visit(s, 'Rana', { customer_id: await customer(s, 'Rana', '+971500000106') });
  const sold = await s.owner.client.rpc('create_sale', {
    p: {
      branch_id: s.owner.branchId, appointment_id: old.id, client_ref: crypto.randomUUID(), lines: [{ kind: 'service', service_id: s.serviceId, qty: 1, employee_id: s.saraId }],
      payments: [{ method: 'cash', amount_minor: 8_000 }],
    },
  });
  expect(sold.error?.message ?? null).toBeNull();
  const sale = ok(await admin.from('sales').select('id, business_date, tax_snapshot').eq('business_id', s.owner.businessId).single())!;
  expect(sale.business_date).toBe(dubaiDate(0));
  expect((sale.tax_snapshot as { visit_date?: string }).visit_date).toBe(dubaiDate(-OLD));
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/sales/${sale.id}`);
  await expect(id(page, 'sale-visit-day')).toContainText('Visit on');
  await shots(page, 'bill');
  await page.evaluate(() => { window.print = () => undefined; });
  await id(page, 'sale-print').click();
  await expect.poll(() => page.evaluate(() => (document.querySelector('[data-printout]')?.shadowRoot?.querySelector('.printout') as HTMLElement | null)?.innerText ?? '')).toContain('Visit on');
});
