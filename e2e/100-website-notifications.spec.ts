/**
 * Website notifications (Arafath's Web Push brief, 16 Dec 2026): the browser is asked only when the person taps Turn On;
 * this device is signed up; "Send Me A Test" reaches this browser only, in the person's language; an online booking
 * reaches the browser with the same words as the phone app; signing out removes the subscription. An iPhone outside the
 * Home Screen gets the guide, a blocked browser the steps to allow, and "Add Saloqo To Your Phone" this device's steps.
 *
 * The browser's push service is the local push-sink: it checks the VAPID signature and reads each message with this
 * test browser's own keys, as a real browser would (the real services need Google's, Mozilla's or Apple's servers).
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';

import type { BrowserContext, Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import ar from '../src/locales/ar.json';
import en from '../src/locales/en.json';

import { admin, createOwner, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { ANON_KEY, SUPABASE_URL, uid } from './support/env';
import { expect, test } from './support/fixtures';
import { id, ownerOn, tab, text } from './support/ui';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** A browser's subscription: its own keys, and an address at the push-sink that carries them so it can read the message. */
function pushDevice(): PushDevice {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = privateKey.export({ format: 'jwk' });
  const p256dh = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
  const auth = randomBytes(16).toString('base64url');
  return { endpoint: `http://kong:8000/functions/v1/push-sink/web/${uid()}?p=${p256dh}&d=${jwk.d}&a=${auth}`, p256dh, auth };
}

/**
 * The browser's permission and push subscription, under the test's control: the permission starts as `permission`,
 * `requestPermission` counts the times the person is asked, and subscribing hands out `device` (kept across reloads).
 * The service worker itself is the real /sw.js.
 */
async function fakeBrowserPush(context: BrowserContext, device: PushDevice, permission: NotificationPermission = 'default') {
  await context.addInitScript(
    ({ device, permission }) => {
      const store = window.localStorage;
      const current = () => (store.getItem('e2e_permission') ?? permission) as NotificationPermission;
      Object.defineProperty(Notification, 'permission', { configurable: true, get: current });
      Notification.requestPermission = async () => {
        store.setItem('e2e_asked', String(Number(store.getItem('e2e_asked') ?? 0) + 1));
        if (current() === 'default') store.setItem('e2e_permission', 'granted');
        return current();
      };
      const make = (key: number[]) => ({
        endpoint: device.endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: new Uint8Array(key).buffer },
        getKey: () => null,
        toJSON: () => ({ endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.p256dh, auth: device.auth } }),
        unsubscribe: async () => {
          store.removeItem('e2e_subscription');
          return true;
        },
      });
      PushManager.prototype.subscribe = async function (options?: PushSubscriptionOptionsInit) {
        const key = Array.from(new Uint8Array(options?.applicationServerKey as ArrayBuffer));
        store.setItem('e2e_subscription', JSON.stringify(key));
        return make(key) as unknown as PushSubscription;
      };
      PushManager.prototype.getSubscription = async function () {
        const saved = store.getItem('e2e_subscription');
        return saved ? (make(JSON.parse(saved) as number[]) as unknown as PushSubscription) : null;
      };
    },
    { device, permission },
  );
}

const asked = (page: Page) => page.evaluate(() => Number(localStorage.getItem('e2e_asked') ?? 0));
const subscribed = (page: Page) => page.evaluate(() => localStorage.getItem('e2e_subscription') !== null);

async function deliveries(tokens: string[]) {
  const { data } = await admin.from('push_deliveries').select('token, status, title, body').in('token', tokens).order('created_at');
  return data ?? [];
}

async function ownerMember(owner: Owner): Promise<string> {
  const { data } = await admin.from('members').select('id').eq('business_id', owner.businessId).eq('role', 'owner').single();
  return data!.id as string;
}

/** A visitor books the first free time two days from now on the salon's booking page (as the page itself does). */
async function bookOnline(owner: Owner, mode: 'gents' | 'ladies') {
  const on = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  if (on.error) throw on.error;
  const slug = on.data as string;
  const { data: service } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
  const visitor = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + 2 * 86_400_000));
  const slots = await visitor.rpc('public_booking_slots', { p_slug: slug, p_date: day, p_services: [service!.id] });
  if (slots.error) throw slots.error;
  const at = (slots.data as { starts_at: string }[])[0]!.starts_at;
  const booked = await visitor.rpc('public_book', {
    p: { slug, service_ids: [service!.id], employee_id: null, starts_at: at, name: 'Omar Visitor', phone: '+971 50 765 4321', notes: '' },
  });
  if (booked.error) throw booked.error;
}

test('the owner turns them on from Home; a test and an online booking reach this browser; signing out removes it', async ({ page, mode }) => {
  test.setTimeout(300_000);
  const owner = await createOwner(mode);
  const memberId = await ownerMember(owner);
  const device = pushDevice();
  await fakeBrowserPush(page.context(), device);
  // The owner's phone app too, to compare its words with the browser's.
  const phone = `ExponentPushToken[e2e-${uid()}]`;
  expect((await owner.client.rpc('register_push_token', { p_business: owner.businessId, p_token: phone, p_platform: 'ios' })).error).toBeNull();
  await ownerOn(page, mode, owner.email, owner.password);

  // No front desk yet, so the owner gets the online-booking alerts: Home offers them. Nothing asked on opening.
  const card = id(page, 'home-alerts-card');
  await expect(card).toContainText(en.webPush.card.title);
  expect(await asked(page)).toBe(0);
  await id(page, 'home-alerts-turn-on').click();
  await expect(text(page, en.webPush.turnedOn)).toBeVisible();
  await expect(card).toHaveCount(0);
  expect(await asked(page)).toBe(1);
  const { data: rows } = await admin
    .from('web_push_subscriptions')
    .select('member_id, branch_id, language, device_label, p256dh, auth')
    .eq('endpoint', device.endpoint);
  expect(rows).toEqual([
    expect.objectContaining({ member_id: memberId, branch_id: owner.branchId, language: 'en', p256dh: device.p256dh, auth: device.auth }),
  ]);
  expect(rows![0]!.device_label).toMatch(/ · /);

  // More → Notifications: On. A test goes to this browser at once, never to the phone.
  await tab(page, 'more');
  await id(page, 'more-notifications').click();
  await expect(id(page, 'push-state-on')).toBeVisible();
  await expect(id(page, 'push-turn-on')).toHaveCount(0);
  await id(page, 'push-send-test').click();
  await expect(text(page, en.webPush.testSent)).toBeVisible();
  await expect
    .poll(async () => (await deliveries([device.endpoint])).map(({ status, title, body }) => ({ status, title, body })), {
      timeout: 60_000,
      intervals: [2_000],
    })
    .toEqual([{ status: 'ok', ...en.notifications.types.push_test }]);
  expect(await deliveries([phone])).toEqual([]);
  // Not a bell alert: the test is only for the device.
  await page.goto('/notifications');
  await expect(id(page, 'notification-push_test')).toHaveCount(0);

  // An online booking: the browser and the phone get the same words (same time format), through the every-minute job.
  await bookOnline(owner, mode);
  const booking = async () => (await deliveries([phone, device.endpoint])).filter((d) => d.title !== en.notifications.types.push_test.title);
  await expect.poll(async () => (await booking()).length, { timeout: 150_000, intervals: [5_000] }).toBe(2);
  const [first, second] = await booking();
  expect(first).toMatchObject({ status: 'ok', title: en.notifications.types.online_booking.title });
  expect(second).toMatchObject({ status: 'ok', title: first!.title, body: first!.body });
  expect(first!.body).toMatch(/^Omar Visitor · .*\d{1,2}:\d{2}\s?(AM|PM)/);

  // In Arabic, the test comes in Arabic.
  await tab(page, 'more');
  await id(page, 'more-language').click();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/notification-settings');
  await expect(id(page, 'push-state-on')).toBeVisible();
  await expect
    .poll(async () => (await admin.from('member_seen').select('language').eq('member_id', memberId).single()).data?.language, { timeout: 30_000 })
    .toBe('ar');
  await page.waitForTimeout(10_500); // one test per 10 seconds
  await id(page, 'push-send-test').click();
  await expect(text(page, ar.webPush.testSent)).toBeVisible();
  await expect
    .poll(async () => (await deliveries([device.endpoint])).some((d) => d.status === 'ok' && d.title === ar.notifications.types.push_test.title), {
      timeout: 60_000,
      intervals: [2_000],
    })
    .toBe(true);

  // Signing out: the server forgets this browser and the browser drops the subscription.
  await page.goto('/more');
  await id(page, 'sign-out').click();
  await expect(id(page, 'sign-in-submit')).toBeVisible();
  await expect
    .poll(async () => (await admin.from('web_push_subscriptions').select('id').eq('endpoint', device.endpoint)).data, { timeout: 15_000 })
    .toEqual([]);
  expect(await subscribed(page)).toBe(false);
});

test('iPhone Safari outside the Home Screen: the guide instead of a button, and the iPhone steps to add Saloqo', async ({ browser, mode }) => {
  const owner = await createOwner(mode);
  const context = await browser.newContext({ userAgent: IPHONE_SAFARI, viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await ownerOn(page, mode, owner.email, owner.password);

  await expect(id(page, 'home-alerts-card')).toBeVisible();
  await id(page, 'home-alerts-turn-on').click();
  await expect(page).toHaveURL(/\/notification-settings$/);
  await expect(id(page, 'push-iphone-guide')).toBeVisible();
  await expect(id(page, 'push-turn-on')).toHaveCount(0);
  await expect(id(page, 'push-iphone-guide')).toContainText(en.webPush.iphone.title);
  await expect(id(page, 'push-iphone-guide')).toContainText(en.addToPhone.steps.iphoneSafari.step3);
  await expect(id(page, 'push-iphone-guide')).toContainText(en.webPush.iphone.needs);

  await id(page, 'push-add-to-phone').click();
  await expect(id(page, 'add-to-phone-iphoneSafari')).toBeVisible();
  for (const step of Object.values(en.addToPhone.steps.iphoneSafari)) await expect(id(page, 'add-to-phone-steps')).toContainText(step);
  await expect(id(page, 'add-to-phone-steps')).not.toContainText(en.addToPhone.steps.androidChrome.step1);
  await context.close();
});

test('blocked on Chrome for Android: the steps to allow them; once allowed, Turn On is back', async ({ browser, mode }) => {
  const owner = await createOwner(mode);
  const context = await browser.newContext({ userAgent: ANDROID_CHROME, viewport: { width: 390, height: 844 }, hasTouch: true });
  await fakeBrowserPush(context, pushDevice(), 'denied');
  const page = await context.newPage();
  await ownerOn(page, mode, owner.email, owner.password);

  await id(page, 'home-alerts-turn-on').click();
  await expect(page).toHaveURL(/\/notification-settings$/);
  await expect(id(page, 'push-state-blocked')).toBeVisible();
  await expect(id(page, 'push-turn-on')).toHaveCount(0);
  for (const step of Object.values(en.webPush.blocked.androidChrome)) await expect(id(page, 'push-blocked-guide')).toContainText(step);
  expect(await asked(page)).toBe(0);

  // The person allowed them in Chrome's settings and comes back.
  await page.evaluate(() => localStorage.setItem('e2e_permission', 'granted'));
  await id(page, 'push-check-again').click();
  await expect(id(page, 'push-state-off')).toBeVisible();
  await expect(id(page, 'push-turn-on')).toBeVisible();

  // "Add Saloqo To Your Phone" from More shows Chrome on Android's steps only.
  await page.goto('/more');
  await id(page, 'more-add-to-phone').click();
  await expect(id(page, 'add-to-phone-androidChrome')).toBeVisible();
  for (const step of Object.values(en.addToPhone.steps.androidChrome)) await expect(id(page, 'add-to-phone-steps')).toContainText(step);
  await context.close();
});

test('the service worker is served from the site root and only handles notifications', async ({ request }) => {
  const res = await request.get('/sw.js');
  expect(res.status()).toBe(200);
  const code = await res.text();
  expect(code).toContain("addEventListener('push'");
  expect(code).toContain("addEventListener('notificationclick'");
  expect(code).not.toContain("addEventListener('fetch'"); // no page caching, no offline copy
});
