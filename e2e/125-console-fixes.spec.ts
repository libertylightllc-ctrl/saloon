/**
 * Owner Console fixes (the owner's check of 25 and 26 Dec 2026): a card request without a signature is safe and says who
 * called; one with a wrong signature stays a problem; an access change reads as words, and saving the same again writes
 * no line; an account's card opens its details; a new code and a new terms date start empty; one clock, Dubai's. Each
 * screen fits a phone in English and Arabic. With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import { randomUUID } from 'crypto';

import { admin, createOwner, dubaiDate, makePlatformAdmin, userClient } from './support/api';
import { LANGS, seen, speak } from './support/azCheck';
import { SUPABASE_URL } from './support/env';
import { expect, test } from './support/fixtures';
import { id, ownerOn, text } from './support/ui';

/** To the local copy of the card function only. */
const call = (agent: string, mode: string, signature?: string) =>
  fetch(`${SUPABASE_URL}/functions/v1/creem-webhook`, {
    method: 'POST',
    headers: { 'user-agent': agent, 'content-type': 'application/json', ...(signature ? { 'creem-signature': signature } : {}) },
    body: JSON.stringify({ eventType: 'checkout.completed', object: { id: 'ch_made_up', mode } }),
  });
const line = async (agent: string) => {
  const { data } = await admin.from('health_log').select('ok, detail, refused, source, times').like('source', `${agent}%`).single().throwOnError();
  return data;
};

test('a card request that is not from Creem is refused and says who called: safe, unless it says live', async ({ page, mode }) => {
  const [stranger, wrong, live] = ['stranger', 'wrong', 'live'].map((n) => `${n}-${randomUUID().slice(0, 8)}`) as [string, string, string];
  const before = await admin.from('card_payments').select('id', { count: 'exact', head: true });
  expect((await call(stranger, 'test')).status).toBe(401);
  expect((await call(live, 'prod')).status).toBe(401);
  expect((await call(wrong, 'test', 'a'.repeat(64))).status).toBe(401);
  expect(await line(stranger)).toEqual({ ok: false, detail: 'Refused: no signature', refused: 'no_signature', source: `${stranger} · says test`, times: 1 });
  expect(await line(live)).toEqual({
    ok: false, detail: 'Refused: it says live but has no signature', refused: 'wrong_signature', source: `${live} · says live`, times: 1,
  });
  expect(await line(wrong)).toEqual({
    ok: false, detail: 'Refused: the signature did not match', refused: 'wrong_signature', source: `${wrong} · says test`, times: 1,
  });
  expect((await admin.from('card_payments').select('id', { count: 'exact', head: true })).count).toBeGreaterThanOrEqual(before.count ?? 0);

  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console');
  await expect(text(page, 'All times are Dubai time')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'console-health-card_webhook-refused')).toContainText(/Refused \d+ requests? that w(asn't|eren't) from Creem \(safe\)/);
  await expect(id(page, 'console-health-card_webhook')).toContainText('Problem');
  await expect(id(page, 'console-health-backup')).toBeVisible();
  await expect(id(page, 'console-backups')).toHaveCount(0);
  await id(page, 'console-tab-activity').click();
  await id(page, 'console-activity-kind-error').click();
  await expect(
    text(page, `Refused a card request without a signature, so not from Creem (safe) · ${stranger} · says test`),
  ).toBeVisible();
  // On a phone too, the whole line is there: who called is at its end.
  await page.setViewportSize({ width: 375, height: 812 });
  const cut = await text(page, stranger).first().evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(cut).toBeLessThanOrEqual(1);
  await expect(text(page, `Error: card payments · Refused: the signature did not match · ${wrong} · says test`)).toBeVisible();
  await expect(text(page, `Error: card payments · Refused: it says live but has no signature · ${live} · says live`)).toBeVisible();
});

test('an access change in words, once; the account’s details; a code and a terms date that start empty', async ({ page, mode }) => {
  const salon = await createOwner(mode, { plan: false });
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await userClient(platform.email, platform.password);
  const until = dubaiDate(40);
  for (let i = 0; i < 2; i += 1)
    await office.rpc('admin_set_access', { p_business: salon.businessId, p: { action: 'set_end', until } }).throwOnError();
  const { data: business } = await admin.from('businesses').select('name').eq('id', salon.businessId).single().throwOnError();

  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=plans');
  const change = id(page, `plan-event-access-${business!.name}`);
  await expect(change).toHaveCount(1, { timeout: 30_000 });
  await expect(change).toContainText('End date changed (free period)');
  await expect(change).not.toContainText('set_end');

  await id(page, 'console-tab-salons').click();
  await id(page, 'console-salon-search').fill(salon.code);
  await expect(id(page, `admin-salon-${salon.code}`)).toContainText('Free Until');
  await expect(id(page, `admin-salon-${salon.code}`)).toContainText('Last active');

  await id(page, 'console-tab-accounts').click();
  await id(page, 'console-account-search').fill(salon.email);
  await id(page, `console-account-${salon.email}`).click();
  await expect(id(page, 'console-account-signIn')).toContainText(salon.email);
  await expect(id(page, 'console-account-salon')).toContainText(business!.name);
  await expect(id(page, 'console-account-status')).toContainText('Switched On');
  await page.keyboard.press('Escape');

  await page.goto('/console?tab=pilot');
  const code = `CF-${randomUUID().slice(0, 8).toUpperCase()}`;
  await expect(id(page, 'pilot-new-uses')).toHaveValue('');
  await id(page, 'pilot-new-code').fill(code);
  await id(page, 'pilot-new-days').fill('60');
  await id(page, 'pilot-new-create').click();
  for (const f of ['code', 'days', 'uses']) await expect(id(page, `pilot-new-${f}`)).toHaveValue('');
  const { data: made } = await admin.from('pilot_codes').select('days, max_uses').eq('code', code).single().throwOnError();
  expect(made).toEqual({ days: 60, max_uses: 1 });
  await office.rpc('admin_disable_pilot_code', { p_code: code }).throwOnError();

  await page.goto('/console?tab=settings');
  await expect(id(page, 'console-terms-date')).toHaveValue('', { timeout: 30_000 });
  await id(page, 'console-terms-reason').fill('Pressed by mistake');
  await expect(id(page, 'console-terms-set')).toBeDisabled();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const lang of LANGS) {
    test(`each changed screen fits: ${lang}`, async ({ page, mode }) => {
      const salon = await createOwner(mode, { plan: false });
      const platform = await createOwner(mode);
      await makePlatformAdmin(platform.email);
      const office = await userClient(platform.email, platform.password);
      await office.rpc('admin_set_access', { p_business: salon.businessId, p: { action: 'set_end', until: dubaiDate(40) } }).throwOnError();
      await admin
        .from('subscriptions')
        .update({ access_type: 'paid', paid_until: dubaiDate(20) })
        .eq('business_id', salon.businessId)
        .throwOnError();
      await call(`visitor-${lang}`, 'prod');
      // As on a normal day: card payments work, and the nightly copy has run.
      await admin
        .from('health_log')
        .insert([
          { kind: 'card_webhook', ok: true, detail: 'checkout.completed' },
          { kind: 'backup', ok: true, detail: '1.4 MB, 10753 rows, 14 files' },
        ])
        .throwOnError();
      const shot = (name: string, focus?: string, at?: 'center' | 'start') => seen(page, `${mode}-console-${name}-${lang}`, focus, at);
      await ownerOn(page, mode, platform.email, platform.password);
      await speak(page, lang);
      await page.goto('/console');
      await expect(id(page, 'console-health-card_webhook-refused')).toBeVisible({ timeout: 30_000 });
      await shot('top');
      await shot('health', 'console-health-card_webhook', 'start');
      await expect(id(page, 'console-health-backup')).toContainText(/10.753/);
      await shot('backups', 'console-health-backup');
      await page.goto('/console?tab=salons');
      await id(page, 'console-salon-search').fill(salon.code);
      await expect(id(page, `admin-salon-${salon.code}`)).toBeVisible({ timeout: 30_000 });
      await shot('salon', `admin-salon-${salon.code}`);
      // A disputed card payment: until its extra days end.
      await admin
        .from('subscriptions')
        .update({ free_until: dubaiDate(-1), grace_until: dubaiDate(5) })
        .eq('business_id', salon.businessId)
        .throwOnError();
      await page.reload();
      await id(page, 'console-salon-search').fill(salon.code);
      if (lang === 'en') await expect(id(page, `admin-salon-${salon.code}`)).toContainText('Payment Failed · Access Until', { timeout: 30_000 });
      await shot('salon-disputed', `admin-salon-${salon.code}`);
      await page.goto('/console?tab=accounts');
      await id(page, 'console-account-search').fill(salon.email);
      await expect(id(page, `console-account-${salon.email}`)).toBeVisible({ timeout: 30_000 });
      await shot('account', `console-account-${salon.email}`);
      await id(page, `console-account-${salon.email}`).click();
      await expect(id(page, 'console-account-status')).toBeVisible();
      await shot('account-details');
      await page.goto('/console?tab=plans');
      await expect(page.locator('[data-testid^="plan-event-access-"]').first()).toBeVisible({ timeout: 30_000 });
      await shot('plans');
      await page.goto('/console?tab=activity');
      await id(page, 'console-activity-kind-error').click();
      await expect(id(page, 'console-activity-error').first()).toBeVisible({ timeout: 30_000 });
      await shot('activity-errors');
      // The salon's owner wrote; the ai-sink stand-in hands a refund to a person.
      await salon.client.rpc('support_send', { p: { body: 'I paid and want a refund', context: { language: lang } } }).throwOnError();
      await page.goto('/console?tab=support');
      await id(page, 'console-support-filter-all').click();
      await id(page, `support-thread-${salon.code}`).click();
      await expect(id(page, 'console-support-input')).toBeVisible({ timeout: 30_000 });
      if (lang === 'en') await expect(page.getByPlaceholder('Your answer')).toBeVisible();
      await shot('support-answer', 'console-support-input');
      await page.goto('/console?tab=pilot');
      await expect(id(page, 'console-pilot-new')).toBeVisible({ timeout: 30_000 });
      await shot('new-code', 'console-pilot-new', 'start');
      await page.goto('/console?tab=settings');
      await expect(id(page, 'console-terms')).toBeVisible({ timeout: 30_000 });
      await shot('terms', 'console-terms', 'start');
    });
  }
});
