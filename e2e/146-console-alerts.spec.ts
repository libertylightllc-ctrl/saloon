/**
 * New salon alert (the owner's job of 29 Dec 2026): a platform owner signs this phone up in the Console, a salon signs up, and
 * the alert reaches the phone, the bell and the email sender. The phone stays signed up after signing out and signing in to a
 * salon, and the salon's own alerts stay off. With E2E_SHOTS=1 it also keeps pictures of the page, the salon and the emails.
 */
import { randomUUID } from 'node:crypto';

import { emailHtml } from '../supabase/functions/_shared/emailLayout';
import { consoleMessage, type ConsoleAlert } from '../supabase/functions/plan-alert/console';
import { admin, createOwner, makePlatformAdmin } from './support/api';
import { LANGS } from './support/azCheck';
import { expect, test } from './support/fixtures';
import { id, ownerOn, signInOwner, snap, tab } from './support/ui';
import { fakeBrowserPush, pushDevice } from './support/webPush';

const send = () => admin.functions.invoke('send-push', { body: {} });
const alertOf = async (business: string, kind = 'new_salon') =>
  (await admin.from('console_alerts' as never).select('*').eq('business_id', business).eq('kind', kind).single().throwOnError()).data as unknown as {
    id: string; sent_to: string[]; push_tries: number; email_id: string | null; emailed_at: string | null;
  };
const phoneOf = async (endpoint: string) =>
  (await admin.from('console_phones' as never).select('*').eq('endpoint', endpoint).maybeSingle().throwOnError()).data as unknown as { id: string; test_at: string | null } | null;
/** The sender runs until this salon's alert is on the phone. */
async function arrives(business: string, phone: string) {
  await expect
    .poll(async () => {
      await send();
      return (await alertOf(business)).sent_to.filter((p) => p === phone).length;
    }, { timeout: 90_000, intervals: [1_000] })
    .toBe(1);
}

test('a new salon reaches the phone and the bell; the phone stays signed up whoever is signed in', async ({ page, context, mode }) => {
  test.setTimeout(300_000);
  const [salons, own] = [pushDevice(), pushDevice()];
  await fakeBrowserPush(context, salons, 'default', own);
  const team = await createOwner(mode);
  await makePlatformAdmin(team.email);
  await ownerOn(page, mode, team.email, team.password);
  await page.goto('/console?tab=alerts');
  const toggle = id(page, 'console-phone-switch').locator('input');
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked({ timeout: 30_000 });
  const phone = (await phoneOf(own.endpoint))!;
  expect(phone.id).toBeTruthy();
  // The first alert goes by itself.
  await expect.poll(async () => (await send(), (await phoneOf(own.endpoint))?.test_at), { timeout: 60_000 }).toBeNull();
  expect(await phoneOf(own.endpoint)).not.toBeNull();
  // Only the Console's alerts: this salon's own are still off here.
  expect((await admin.from('web_push_subscriptions').select('id').eq('user_id', (await admin.from('members').select('user_id').eq('business_id', team.businessId).eq('role', 'owner').single()).data!.user_id!)).data).toEqual([]);

  // A salon signs up.
  const shop = await createOwner(mode === 'gents' ? 'unisex' : 'ladies', {
    // A stranger types the name: code and links in it are only words in the bell's list and in the salon's window.
    businessName: `Alert ${randomUUID().slice(0, 6)}${process.env.E2E_SHOTS ? '' : ' <img src=x onerror=window.bad=1> https://evil.example'}`,
  });
  await arrives(shop.businessId, phone.id);
  // Its email was handed over, or waits because this shared test database had its 20 of today.
  await admin.functions.invoke('plan-alert', { body: {} });
  const { data: emailed } = await admin.from('console_alerts' as never).select('id').not('emailed_at', 'is', null).limit(1);
  expect(emailed).toHaveLength(1);
  // The bell, the list, and the salon behind the row.
  const code = (await admin.from('businesses').select('code, name').eq('id', shop.businessId).single()).data!;
  await page.goto('/console');
  await expect(id(page, 'console-bell')).toHaveAttribute('aria-label', /[1-9]/, { timeout: 30_000 });
  await id(page, 'console-bell').click();
  const row = page.getByTestId('console-alert-new_salon').filter({ hasText: code.name, visible: true });
  await expect(row).toBeVisible({ timeout: 30_000 });
  const harmless = async () => {
    expect(await page.evaluate(() => 'bad' in window)).toBe(false);
    await expect(page.locator('img[src="x"], a[href*="evil.example"]')).toHaveCount(0);
  };
  await harmless();
  await row.click();
  await expect(page).toHaveURL(new RegExp(`tab=salons&salon=${code.code}`));
  await expect(page.getByText(code.name).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  await harmless();

  // Signed out, and signed in to a salon that has nothing to do with the Console: the phone still gets the next one.
  await page.goto('/');
  await tab(page, 'more');
  await id(page, 'sign-out').click();
  await expect(id(page, 'sign-out')).toHaveCount(0, { timeout: 30_000 });
  expect(await phoneOf(own.endpoint)).not.toBeNull();
  // Signing out opens the first page by itself, which can cut this off on the slower development server.
  await expect(async () => void (await page.goto('/sign-in'))).toPass({ timeout: 30_000 });
  await signInOwner(page, shop.email, shop.password);
  expect(await page.evaluate(() => localStorage.getItem('e2e_console_subscription'))).not.toBeNull();
  const next = await createOwner(mode, { businessName: `Alert ${randomUUID().slice(0, 6)}` });
  await arrives(next.businessId, phone.id);
  // A salon's login cannot open the Console, so a tap leads home.
  await page.goto('/console?tab=alerts');
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'console-phone')).toHaveCount(0);
});

test('the phone is turned off in the Console, also from another one', async ({ page, context, mode }) => {
  test.setTimeout(180_000);
  const [own, lost] = [pushDevice(), pushDevice()];
  await fakeBrowserPush(context, pushDevice(), 'default', own);
  const team = await createOwner(mode);
  await makePlatformAdmin(team.email);
  await team.client.rpc('admin_console_phone_on', { p_endpoint: lost.endpoint, p_p256dh: lost.p256dh, p_auth: lost.auth, p_label: 'iPhone · Safari' }).throwOnError();
  await ownerOn(page, mode, team.email, team.password);
  await page.goto('/console?tab=alerts');
  await id(page, 'console-phone-other-off').click({ timeout: 30_000 });
  await expect(id(page, 'console-phone-other-off')).toHaveCount(0, { timeout: 30_000 });
  expect(await phoneOf(lost.endpoint)).toBeNull();
  const toggle = id(page, 'console-phone-switch').locator('input');
  await toggle.click();
  await expect(toggle).toBeChecked({ timeout: 30_000 });
  await id(page, 'console-phone-test').click();
  await expect.poll(async () => (await send(), (await phoneOf(own.endpoint))?.test_at), { timeout: 60_000 }).toBeNull();
  await toggle.click();
  await expect(toggle).not.toBeChecked({ timeout: 30_000 });
  await expect.poll(() => phoneOf(own.endpoint)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('e2e_console_subscription'))).toBeNull();
});

test('pictures for the owner', async ({ page, context, mode }) => {
  test.skip(!process.env.E2E_SHOTS, 'only when asked for');
  test.setTimeout(400_000);
  await fakeBrowserPush(context, pushDevice(), 'default', pushDevice());
  const team = await createOwner(mode);
  await makePlatformAdmin(team.email);
  const made = [];
  for (const [name, country] of [['Glow Unisex Studio', 'India'], ['Doha Gents Lounge', 'Qatar'], ['Pearl Beauty Parlour', 'UAE']] as const) {
    const shop = await createOwner(name.startsWith('Doha') ? 'gents' : name.startsWith('Glow') ? 'unisex' : 'ladies', { businessName: name });
    await admin.from('businesses').update({ country_code: { India: 'IN', Qatar: 'QA', UAE: 'AE' }[country] }).eq('id', shop.businessId).throwOnError();
    made.push(shop.businessId);
  }
  await admin.from('console_alerts' as never).delete().not('id', 'is', null).throwOnError();
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const lines = [
    { kind: 'new_salon', business_id: made[0], at: 200 },
    { kind: 'new_salon', business_id: made[1], at: 140 },
    { kind: 'plan_chosen', business_id: made[1], plan: 'starter', months: 3, at: 95 },
    { kind: 'card_unfinished', business_id: made[2], plan: 'advanced', months: 1, at: 70 },
    { kind: 'card_paid', business_id: made[2], plan: 'advanced', months: 1, at: 20 },
  ];
  for (const { at, ...line } of lines)
    await admin.from('console_alerts' as never).insert({ ...line, ref: randomUUID(), happened_at: ago(at), created_at: ago(at) } as never).throwOnError();
  const user = (await admin.from('members').select('user_id').eq('business_id', team.businessId).eq('role', 'owner').single()).data!.user_id!;
  const unread = () => admin.from('platform_admins').update({ alerts_seen_at: ago(100) } as never).eq('user_id', user).throwOnError();
  await ownerOn(page, mode, team.email, team.password);
  for (const lang of LANGS)
    for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
      await unread();
      await page.goto('/console');
      await expect(id(page, 'console-bell')).toHaveAttribute('aria-label', /3/, { timeout: 30_000 });
      await page.waitForTimeout(1_500);
      await snap(page, `console-bell-${size}-${lang}`, mode as 'gents');
      await id(page, 'console-bell').click();
      await expect(id(page, 'console-phone-switch')).toBeVisible();
      const toggle = id(page, 'console-phone-switch').locator('input');
      if (!(await toggle.isChecked())) await toggle.click();
      await expect(toggle).toBeChecked({ timeout: 30_000 });
      await page.waitForTimeout(5_000);
      await snap(page, `console-alerts-${size}-${lang}`, mode as 'gents');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.getByTestId('console-alert-card_paid').filter({ visible: true }).click();
      await page.waitForTimeout(2_500);
      await snap(page, `console-salon-${size}-${lang}`, mode as 'gents');
    }
  // The emails, as they are made.
  const facts = (kind: string, more: Partial<ConsoleAlert> = {}): ConsoleAlert => ({ id: 'a', kind, at: '2026-12-28T14:56:00Z', salon: 'Glow Unisex Studio', code: 'glow', country: 'IN', type: 'unisex', ...more });
  const emails = {
    'new-salon': [facts('new_salon')],
    unfinished: [facts('card_unfinished', { plan: 'advanced', months: 1 })],
    summary: [facts('new_salon'), facts('plan_chosen', { plan: 'starter', months: 3, at: '2026-12-28T15:20:00Z' }), facts('new_salon', { salon: 'Doha Gents Lounge', country: 'QA', type: 'gents', at: '2026-12-28T15:55:00Z' })],
  };
  await page.setViewportSize({ width: 640, height: 700 });
  for (const [name, alerts] of Object.entries(emails)) {
    const m = consoleMessage({ email_id: 'e', summary: alerts.length > 1, day: '2026-12-28', alerts });
    await page.setContent(emailHtml(m.subject, m.text, { button: m.button }));
    await page.waitForTimeout(500);
    await snap(page, `email-${name}`, mode as 'gents');
  }
});
