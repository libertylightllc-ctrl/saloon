/**
 * The bell shows every alert (owner's decision, 29 Dec 2026): the owner gets all booking alerts, whoever works there; they stay
 * after a move or a cancellation and say so; a tap opens that booking; nobody sees a booking that is not theirs; and alerts
 * that stopped by themselves start again, or Home says so.
 */
import type { Page } from '@playwright/test';

import ar from '../src/locales/ar.json';
import en from '../src/locales/en.json';
import ur from '../src/locales/ur.json';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { homeCard, id, openMore, ownerOn, staffOn, tab, text } from './support/ui';
import { fakeBrowserPush, pushDevice } from './support/webPush';

test.use({ viewport: { width: 390, height: 844 } });

/** With E2E_SHOTS=1: a phone and a computer picture for the owner's review. */
async function shots(page: Page, name: string) {
  if (process.env.E2E_SHOTS !== '1') return;
  const was = page.viewportSize()!;
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `e2e-results/shots/bell-${name}-${test.info().project.name}-${width}.png` });
  }
  await page.setViewportSize(was);
}

/** A booking with a customer and the service, made by nobody signed in (as the website does). */
async function booking(s: Salon7, name: string, hour: number, days = 1): Promise<string> {
  const day = dubaiDate(days);
  const customer = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name, phone: `+9715000010${hour}` }).select('id').single())!;
  const row = ok(
    await admin
      .from('appointments')
      .insert({
        business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: name, customer_id: customer.id, employee_id: s.saraId,
        status: 'booked', source: 'phone', scheduled_at: `${day}T${hour}:00:00+04:00`, business_date: day, duration_min: 60,
      })
      .select('id')
      .single(),
  )!;
  ok(await admin.from('appointment_services').insert({ appointment_id: row.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }).select('id'));
  return row.id as string;
}
const change = async (visit: string, to: object) => ok(await admin.from('appointments').update(to).eq('id', visit).select('id'));
const ownerMember = async (s: Salon7) => ok(await admin.from('members').select('id').eq('business_id', s.owner.businessId).eq('role', 'owner').single())!.id as string;
const language = async (page: Page, name: string) => {
  await page.goto('/more');
  await openMore(page, 'language');
  await page.getByRole('button', { name }).click();
};

test('the owner sees every booking alert, what became of it, and a tap opens the booking', async ({ page, mode }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode); // it has a front desk login: the old rule told the owner nothing
  const moved = await booking(s, 'Rana', 11);
  await change(moved, { scheduled_at: `${dubaiDate(1)}T16:00:00+04:00` });
  const gone = await booking(s, 'Lina', 12);
  await change(gone, { status: 'cancelled', cancel_reason: 'Asked to cancel' });
  await booking(s, 'Maya', 13);

  await ownerOn(page, mode, s.owner.email, s.owner.password);
  const counts = async () => ok(await s.owner.client.rpc('my_unread_alerts', { p_member: await ownerMember(s) })) as unknown as { bookings: number; other: number };
  const { bookings, other } = await counts();
  expect(bookings).toBe(5);
  await expect(id(page, 'home-bell')).toHaveAccessibleName(new RegExp(`\\b${bookings + other} unread`));
  await id(page, 'home-bell').click();
  await expect(id(page, 'notifications-tab-bookings')).toHaveAttribute('aria-selected', 'true');
  await expect(id(page, 'notification-new_booking')).toHaveCount(3);
  await expect(page.getByText(`Rana · ${s.service}`).filter({ visible: true }).first()).toBeVisible();
  await expect(id(page, 'alert-moved').first()).toBeVisible();
  await expect(id(page, 'alert-cancelled').first()).toBeVisible();
  await expectFits(page, 'the bell');
  await shots(page, 'list-en');

  await id(page, 'notification-online_moved').click();
  await expect(page).toHaveURL(new RegExp(`visit=${moved}`));
  await expect(id(page, 'alert-visit')).toContainText('Rana');
  await expect(id(page, 'alert-visit')).toContainText(/4:00|16:00/);
  await expectFits(page, 'the booking of an alert');
  await shots(page, 'tap-en');
  await id(page, 'alert-visit-close').click();
  await expect(id(page, 'alert-visit')).toHaveCount(0);
  expect((await counts()).bookings).toBe(4);

  for (const [name, words, code] of [['العربية', ar, 'ar'], ['اردو', ur, 'ur']] as const) {
    await language(page, name);
    await page.goto('/notifications');
    await expect(id(page, 'notifications-tab-bookings')).toContainText(words.notifications.tabs.bookings);
    await expect(id(page, 'alert-moved').first()).toContainText(words.notifications.moved);
    await expectFits(page, `the bell in ${code}`);
    await shots(page, `list-${code}`);
  }
});

test('Show More reaches the older ones, each once', async ({ page, mode }) => {
  const s = await salon7(mode);
  const member = await ownerMember(s);
  const visit = await booking(s, 'Rana', 11);
  const made = (n: number) => new Date(Date.now() - (n + 1) * 3_600_000).toISOString();
  ok(
    await admin
      .from('notifications')
      .insert(
        Array.from({ length: 120 }, (_, n) => ({
          business_id: s.owner.businessId, branch_id: s.owner.branchId, member_id: member, type: 'online_booking', title: 'x', body: 'x', entity_type: 'appointment',
          entity_id: visit, data: { customer: `Visitor ${n}`, at: made(n - 48) }, dedupe_key: `many-${n}`, created_at: made(n), pushed_at: made(n),
        })),
      )
      .select('id'),
  );
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/notifications');
  const rows = id(page, 'notification-online_booking');
  await expect(rows).toHaveCount(49); // and the booking itself: 50
  await id(page, 'notifications-more').scrollIntoViewIfNeeded();
  await shots(page, 'more');
  // A refresh at the same moment (coming back to the window) does not lose the tap.
  await page.route('**/rest/v1/rpc/my_alerts*', async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue();
  });
  await id(page, 'notifications-more').click();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(rows).toHaveCount(99);
  await page.unroute('**/rest/v1/rpc/my_alerts*');
  await id(page, 'notifications-more').click();
  await expect(rows).toHaveCount(120);
  await expect(id(page, 'notifications-more')).toHaveCount(0);
});

test('a booking given to someone else: the first stylist sees nothing more, in the list and on a tap', async ({ page, mode, device }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const visit = await booking(s, 'Rana', 11);
  await staffOn(page, mode, s.owner.code, s.sara.username, s.sara.password);
  await page.goto('/notifications');
  await expect(id(page, 'notification-new_booking')).toContainText(`Rana · ${s.service}`);

  await change(visit, { employee_id: s.adamId });
  await change(visit, { scheduled_at: `${dubaiDate(1)}T17:00:00+04:00` });
  await page.reload();
  await expect(id(page, 'notification-booking_moved')).toHaveCount(1);
  await expect(id(page, 'notification-booking_moved')).toContainText('Rana · now with someone else');
  // Not the service, not the new time, not the name of the other stylist. "Moved" is only what their own alert told them.
  for (const row of [id(page, 'notification-new_booking'), id(page, 'notification-booking_moved')]) {
    await expect(row).not.toContainText(s.service);
    await expect(row).not.toContainText(/5:00|17:00|Adam/);
  }
  await expect(id(page, 'alert-moved')).toHaveCount(2);
  await change(visit, { status: 'cancelled', cancel_reason: 'Asked to cancel' });
  await page.reload();
  await expect(id(page, 'alert-moved')).toHaveCount(2);
  await expect(id(page, 'alert-cancelled')).toHaveCount(0);
  await shots(page, 'stylist-list');
  await id(page, 'notification-new_booking').click();
  await expect(id(page, 'alert-visit-none')).toHaveText(en.notifications.cannotOpen);
  await expect(id(page, 'alert-visit')).not.toContainText('Rana');
  await shots(page, 'stylist-tap');

  const adam = await device();
  await staffOn(adam, mode, s.owner.code, s.adam.username, s.adam.password);
  await adam.goto('/notifications');
  // For Adam it is a booking that came to them, then a new time, then the cancellation.
  await expect(id(adam, 'notification-online_moved')).toHaveCount(2);
  await id(adam, 'notification-online_moved').first().click();
  await expect(id(adam, 'alert-visit')).toContainText('Rana');
  await expect(id(adam, 'alert-visit')).toContainText(en.status.cancelled);
});

test('a browser that dropped the sign-up starts again by itself; one that blocks is told on Home', async ({ page, mode }) => {
  test.setTimeout(150_000);
  const s = await salon7(mode);
  const phone = pushDevice();
  await fakeBrowserPush(page.context(), phone, 'granted');
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await homeCard(page, 'home-alerts-card');
  await id(page, 'home-alerts-turn-on').click();
  await expect(text(page, en.webPush.turnedOn)).toBeVisible();
  const signedUp = async () => (await admin.from('web_push_subscriptions').select('id').eq('endpoint', phone.endpoint)).data?.length;
  await expect.poll(signedUp).toBe(1);

  await admin.from('web_push_subscriptions').delete().eq('endpoint', phone.endpoint);
  await page.evaluate(() => localStorage.removeItem('e2e_subscription'));
  await page.reload();
  await expect.poll(signedUp, { timeout: 30_000 }).toBe(1);
  await expect(id(page, 'home-alerts-off')).toHaveCount(0);
  await expect(id(page, 'home-alerts-card')).toHaveCount(0);

  await page.evaluate(() => {
    localStorage.removeItem('e2e_subscription');
    localStorage.setItem('e2e_permission', 'denied');
  });
  await page.reload();
  await expect(id(page, 'home-alerts-off')).toContainText(en.webPush.card.offTitle);
  await expectFits(page, 'Home with alerts off');
  await shots(page, 'home-off');
  await id(page, 'home-alerts-not-now').click();
  await expect(id(page, 'home-alerts-off')).toHaveCount(0);
  await tab(page, 'more');
  await tab(page, 'index');
  await expect(id(page, 'home-alerts-off')).toHaveCount(0);
});
