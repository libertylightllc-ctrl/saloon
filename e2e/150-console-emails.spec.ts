/**
 * Console emails (owner, 29 Dec 2026, migration 246): a platform owner writes to a salon owner from the salon's window. It asks once
 * more, sends from Team Saloqo, and the history says what became of it, told by the signed calls of the email service. The payment
 * box starts empty. And the code in the confirm email works beside its link. With E2E_SHOTS=1 it also keeps pictures.
 */
import { randomUUID } from 'node:crypto';

import { sign } from '../supabase/functions/mail-events/events';
import { admin, createOwner, createStaff, latestCode, makePlatformAdmin } from './support/api';
import { LANGS } from './support/azCheck';
import { SUPABASE_URL } from './support/env';
import { expect, test } from './support/fixtures';
import { id, ownerOn, snap } from './support/ui';

/** The local stack's made-up key (supabase/config.toml). */
const KEY = 'local-bWFkZSB1cCBmb3IgdGhlIHRlc3Rz';
async function news(type: string, message: string, data: object = {}, key = KEY): Promise<number> {
  const raw = JSON.stringify({ type, created_at: new Date().toISOString(), data: { email_id: randomUUID(), tags: { owner_email: message }, ...data } });
  const time = String(Math.floor(Date.now() / 1000));
  const res = await fetch(`${SUPABASE_URL}/functions/v1/mail-events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'svix-id': 'msg_1', 'svix-timestamp': time, 'svix-signature': `v1,${await sign(key, 'msg_1', time, raw)}` },
    body: raw,
  });
  return res.status;
}
interface Mail { id: string; state: string; to_email: string; subject: string; body: string }
const mailsOf = async (business: string) =>
  (await admin.from('owner_messages' as never).select('id, state, to_email, subject, body').eq('business_id', business).order('created_at').throwOnError()).data as unknown as Mail[];
const stateOf = async (business: string) => (await mailsOf(business))[0]?.state;

test('an email is written, asked about once more and sent; its history follows it', async ({ page, mode }) => {
  test.setTimeout(240_000);
  const team = await createOwner(mode);
  await makePlatformAdmin(team.email);
  const shop = await createOwner(mode, { businessName: `Mail ${randomUUID().slice(0, 6)}`, plan: false });
  await createStaff(shop, 'cashier');
  await ownerOn(page, mode, team.email, team.password);
  await page.goto(`/console?tab=salons&salon=${shop.code}`);
  await expect(id(page, 'console-salon-counts')).toHaveText('Branches: 1 · Logins: 2 (the owner and staff: 1)', { timeout: 30_000 });
  // The amount that arrived is typed.
  await expect(id(page, 'admin-amount')).toHaveValue('');
  await expect(id(page, 'admin-activate')).toBeDisabled();

  await expect(id(page, 'console-mail-to')).toContainText(shop.email);
  await expect(id(page, 'console-mail-from')).toContainText('Team Saloqo <hello@saloqo.com>');
  await expect(id(page, 'console-mail-no-marketing')).toBeVisible();
  await id(page, 'console-mail-subject').fill('Your question');
  await id(page, 'console-message-text').fill('Hello,\n\nHere is the answer to your question.\n\nTeam Saloqo');
  await id(page, 'console-message-email').click();
  await expect(id(page, 'console-mail-sure')).toContainText(shop.email);
  await expect(id(page, 'console-mail-sure')).toContainText('Your question');
  // Back keeps the words; nothing went.
  await id(page, 'console-mail-back').click();
  await expect(id(page, 'console-mail-subject')).toHaveValue('Your question');
  expect(await mailsOf(shop.businessId)).toEqual([]);
  await id(page, 'console-message-email').click();
  await id(page, 'console-mail-yes').click();
  await expect.poll(() => mailsOf(shop.businessId)).toHaveLength(1);
  // Handed over: by the database's own call, or by this one.
  await expect
    .poll(async () => (await admin.functions.invoke('plan-alert', { body: {} }), stateOf(shop.businessId)), { timeout: 60_000 })
    .toBe('handed');
  const mail = (await mailsOf(shop.businessId))[0]!;
  expect(mail).toMatchObject({ to_email: shop.email, subject: 'Your question', body: 'Hello,\n\nHere is the answer to your question.\n\nTeam Saloqo' });

  // Only signed calls count.
  expect(await news('email.delivered', mail.id, {}, `whsec_${Buffer.from('another key').toString('base64')}`)).toBe(401);
  expect(await stateOf(shop.businessId)).toBe('handed');
  expect(await news('email.delivered', mail.id)).toBe(200);
  expect(await stateOf(shop.businessId)).toBe('delivered');
  expect(await news('email.bounced', mail.id, { bounce: { message: `The mailbox ${shop.email} does not exist` } })).toBe(200);
  await page.goto(`/console?tab=salons&salon=${shop.code}`);
  await expect(id(page, 'console-mail-bounced')).toContainText('Came back', { timeout: 30_000 });
  await expect(id(page, 'console-mail-bounced')).toContainText('The mailbox … does not exist');

  // Another salon's owner cannot read or send.
  expect((await shop.client.rpc('admin_owner_messages' as never, { p_business: shop.businessId } as never)).error?.message).toContain('not_allowed');
});

test('the code in the confirm email confirms too, without the link', async ({ page, mode }) => {
  const owner = await createOwner(mode, { emailConfirmed: false });
  await ownerOn(page, mode, owner.email, owner.password);
  await id(page, 'confirm-email-resend').click();
  const code = await latestCode(owner.email);
  await id(page, 'confirm-email-code').fill(code === '123456' ? '654321' : '123456');
  await id(page, 'confirm-email-code-send').click();
  await expect(id(page, 'confirm-email-code-error')).toBeVisible();
  await id(page, 'confirm-email-code').fill(code);
  await id(page, 'confirm-email-code-send').click();
  await expect(id(page, 'confirm-email-banner')).toHaveCount(0, { timeout: 30_000 });
  // Still signed in here.
  await page.reload();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'confirm-email-banner')).toHaveCount(0);
});

test('pictures for the owner', async ({ page, mode }) => {
  test.skip(!process.env.E2E_SHOTS, 'only when asked for');
  test.setTimeout(400_000);
  const team = await createOwner(mode);
  await makePlatformAdmin(team.email);
  const shop = await createOwner('ladies', { businessName: 'Pearl Beauty Parlour', plan: false });
  for (const role of ['staff', 'staff', 'cashier'] as const) await createStaff(shop, role);
  const user = (await shop.client.auth.getUser()).data.user!.id;
  // A made-up mistyped address, for the hint; the salon is this test's own.
  const typo = `mona.${randomUUID().slice(0, 6)}@gami.com`;
  await admin.auth.admin.updateUserById(user, { email: typo, email_confirm: true });
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  for (const [state, subject, reason, at] of [
    ['delivered', 'Pearl Beauty Parlour on Saloqo', null, 3000],
    ['bounced', 'Your question about the calendar', 'The mailbox … does not exist', 1500],
    ['handed', 'Your plan', null, 6],
  ] as const)
    await admin.from('owner_messages' as never).insert({ id: randomUUID(), business_id: shop.businessId, user_id: user, to_email: typo, subject, body: 'Hello,\n\nTeam Saloqo', state, reason, created_at: ago(at), state_at: ago(at - 2) } as never).throwOnError();
  await ownerOn(page, mode, team.email, team.password);
  for (const lang of LANGS)
    for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
      await page.goto(`/console?tab=salons&salon=${shop.code}`);
      await expect(id(page, 'console-salon-counts')).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1_200);
      await snap(page, `mail-1-top-${size}-${lang}`, mode as 'gents');
      await id(page, 'console-mail-from').scrollIntoViewIfNeeded();
      await snap(page, `mail-2-write-${size}-${lang}`, mode as 'gents');
      await id(page, 'console-mail-left').scrollIntoViewIfNeeded();
      await snap(page, `mail-3-send-${size}-${lang}`, mode as 'gents');
      await id(page, 'console-mails').scrollIntoViewIfNeeded();
      await snap(page, `mail-4-history-${size}-${lang}`, mode as 'gents');
      await id(page, 'console-message-email').click();
      await id(page, 'console-mail-sure').scrollIntoViewIfNeeded();
      await snap(page, `mail-5-sure-${size}-${lang}`, mode as 'gents');
      await id(page, 'admin-amount').scrollIntoViewIfNeeded();
      await snap(page, `mail-6-payment-${size}-${lang}`, mode as 'gents');
    }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.setItem('settings.language', 'en'));
  const fresh = await createOwner(mode, { emailConfirmed: false });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/sign-in');
  await ownerOn(page, mode, fresh.email, fresh.password);
  await expect(id(page, 'confirm-email-code')).toBeVisible({ timeout: 30_000 });
  await snap(page, 'mail-7-confirm-code', mode as 'gents');
});
