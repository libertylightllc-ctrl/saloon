/**
 * Release 7 B-1. Remind Me: the browser is asked only on the tap, the reminder reaches this device through the
 * every-minute job, Turn Off removes it, a staff sign-in on the same browser never starts the team's alerts, and an
 * iPhone outside the Home Screen gets the steps. Send Booking Link: WhatsApp opens with a link that holds no name and
 * no phone number, and the booking page opens with those services and that person chosen.
 */
import type { Page } from '@playwright/test';

import en from '../src/locales/en.json';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { openPage, salon7, visitorDetails, type Salon7 } from './support/salon7';
import { customerRules, id, ownerOn } from './support/ui';
import { AGENTS, fakeBrowserPush, pushDevice } from './support/webPush';

async function bookTomorrow(visitor: Page, s: Salon7) {
  await openPage(visitor, s);
  await id(visitor, `booking-service-${s.service}`).click();
  await id(visitor, `booking-day-${dubaiDate(2)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toBeVisible();
  const row = ok(await admin.from('appointments').select('id, booking_token').eq('branch_id', s.owner.branchId).eq('customer_name', 'Omar Visitor').single())!;
  return { id: row.id as string, token: row.booking_token as string };
}
const devices = async (booking: string) => ok(await admin.from('booking_push').select('endpoint, day_for, language').eq('appointment_id', booking)) as { endpoint: string; day_for: string | null; language: string }[];

/** A zone where it is about noon now, so that a reminder may ring whenever the tests run. */
const noon = () => {
  const ahead = 12 - new Date().getUTCHours();
  return ahead === 0 ? 'Etc/GMT' : `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
};

test('Remind Me: asked only on the tap, it reaches this device, and it can be turned off', async ({ device, mode }) => {
  test.setTimeout(300_000);
  const s = await salon7(mode);
  const visitor = await device();
  const push = pushDevice();
  await fakeBrowserPush(visitor.context(), push);
  const asked = () => visitor.evaluate(() => Number(localStorage.getItem('e2e_asked') ?? 0));
  const booking = await bookTomorrow(visitor, s);

  await expect(id(visitor, 'remind-times')).toContainText(/\d/);
  expect(await asked()).toBe(0);
  await id(visitor, 'remind-me').click();
  await expect(id(visitor, 'remind-card-on')).toBeVisible();
  expect(await asked()).toBe(1);
  expect(await devices(booking.id)).toEqual([{ endpoint: push.endpoint, day_for: null, language: 'en' }]);
  // Kept when the page is opened again, without asking.
  await visitor.reload();
  await expect(id(visitor, 'remind-card-on')).toBeVisible();
  expect(await asked()).toBe(1);

  // One day before: sent once, by the job that runs every minute.
  ok(await admin.from('businesses').update({ timezone: noon() }).eq('id', s.owner.businessId).select('id'));
  const at = new Date(Date.now() + 86_400_000 + 5_000);
  at.setMilliseconds(0);
  ok(await admin.from('appointments').update({ scheduled_at: at.toISOString() }).eq('id', booking.id).select('id'));
  await expect.poll(async () => Date.parse((await devices(booking.id))[0]?.day_for ?? ''), { timeout: 180_000, intervals: [5_000] }).toBe(at.getTime());
  // The push service's exact answer is written down, and nothing private with it. The stand-in refuses a Topic header.
  const answers = async () => (ok(await admin.from('health_log').select('ok, detail').eq('kind', 'push').ilike('detail', 'Booking reminder:%')) as { ok: boolean; detail: string }[]);
  await expect.poll(async () => (await answers()).filter((a) => a.ok && /HTTP 201, id [0-9a-f-]{36}/.test(a.detail)).length, { timeout: 30_000 }).toBeGreaterThan(0);
  const link = (ok(await admin.from('appointments').select('booking_token').eq('id', booking.id)) as { booking_token: string }[])[0]!.booking_token;
  for (const { detail } of await answers()) {
    for (const secret of ['http:', 'https:', 'private-message-address', link, push.p256dh, push.auth]) expect(detail).not.toContain(secret);
  }

  await visitor.reload();
  await id(visitor, 'remind-off').click();
  await expect(id(visitor, 'remind-me')).toBeVisible();
  expect(await devices(booking.id)).toEqual([]);
});

test("Remind Me never turns on the team's alerts when someone signs in on the same browser", async ({ page, mode }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode);
  const push = pushDevice();
  await fakeBrowserPush(page.context(), push);
  const booking = await bookTomorrow(page, s);
  await id(page, 'remind-me').click();
  await expect(id(page, 'remind-card-on')).toBeVisible();
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/notification-settings');
  await expect(id(page, 'push-turn-on')).toBeVisible();
  const team = async () => ok(await admin.from('web_push_subscriptions').select('id').eq('endpoint', push.endpoint));
  expect(await team()).toEqual([]);
  // Nor after the reminders are turned off again (found on live, 28 Dec 2026).
  await page.goto(`/booking/${booking.token}`);
  await id(page, 'remind-off').click();
  await expect(id(page, 'remind-me')).toBeVisible();
  await page.goto('/notification-settings');
  await expect(id(page, 'push-turn-on')).toBeVisible();
  await page.waitForTimeout(3_000);
  expect(await team()).toEqual([]);
});

test('Remind Me on an iPhone: the steps first, and the icon of this booking', async ({ browser, device, mode }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode);
  const booking = await bookTomorrow(await device(), s);
  const context = await browser.newContext({ userAgent: AGENTS.iphoneSafari, hasTouch: true, viewport: { width: 390, height: 844 } });
  await context.addInitScript(() => {
    // iOS has no PushManager outside the Home Screen.
    delete (window as { PushManager?: unknown }).PushManager;
  });
  const phone = await context.newPage();
  await phone.goto(`/booking/${booking.token}`);
  await expect(id(phone, 'remind-card-iosInstall')).toBeVisible();
  await expect(id(phone, 'remind-steps')).toContainText(en.remind.iphoneThen);
  await expect(id(phone, 'remind-me')).toHaveCount(0);
  await expect(phone.locator('link[rel="manifest"]')).toHaveAttribute('href', '/booking.webmanifest');
  const manifest = (await (await phone.request.get('/booking.webmanifest')).json()) as Record<string, unknown>;
  expect(manifest).not.toHaveProperty('start_url');
  expect(manifest).toMatchObject({ name: 'My Booking', display: 'standalone' });
  await phone.goto(`/b/${s.slug}`);
  await expect(phone.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await context.close();
});

test('Send Booking Link: the services and the person are chosen, with no name or number in the link', async ({ page, mode, device }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode);
  const customer = ok(
    await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Rana Booker', phone: '+971507654321' }).select('id').single(),
  )!.id as string;
  await page.addInitScript(() => {
    const w = window as Window & { __opened?: string[] };
    w.__opened = [];
    window.open = ((url?: string | URL) => {
      w.__opened!.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/customers/${customer}`);
  await customerRules(page);
  await id(page, 'customer-booking-link').click();
  const sheet = id(page, 'booking-link');
  await sheet.getByTestId(`booking-service-${s.service}`).click();
  await sheet.getByTestId('booking-staff-Sara').click();
  await id(page, 'booking-link-send').click();
  const opened = () => page.evaluate(() => (window as Window & { __opened?: string[] }).__opened ?? []);
  await expect.poll(async () => (await opened()).length).toBe(1);
  const url = new URL((await opened())[0]!);
  expect(url.href).toMatch(/^https:\/\/wa\.me\/971507654321\?/);
  const text = url.searchParams.get('text')!;
  const link = new URL(text.split('\n').find((l) => l.startsWith('https://'))!);
  expect(link.pathname + link.search).toBe(`/b/${s.slug}?s=${s.serviceId.slice(0, 8)}&w=${s.saraId.slice(0, 8)}`);

  const visitor = await device();
  await visitor.goto(link.pathname + link.search);
  await expect(id(visitor, 'booking-salon')).toBeVisible({ timeout: 30_000 });
  await id(visitor, `booking-day-${dubaiDate(2)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Rana Booker');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toBeVisible();
  const made = ok(await admin.from('appointments').select('employee_id').eq('branch_id', s.owner.branchId).eq('customer_name', 'Rana Booker').single())!;
  expect(made.employee_id).toBe(s.saraId);

  // Blocked from online booking: the team is told the page will ask them to call.
  ok(await s.owner.client.rpc('set_customer_flag', { p_branch: s.owner.branchId, p_customer: customer, p_kind: 'blocked', p_reason: 'Three missed visits' }));
  await page.reload();
  await id(page, 'customer-booking-link').click();
  await expect(id(page, 'booking-link-blocked')).toHaveText(en.bookLink.blocked);
});
