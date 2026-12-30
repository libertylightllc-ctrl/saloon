/**
 * The Console's own login (owner, 30 Dec 2026): console.saloqo.com asks for a password and the code of an authenticator app; a
 * salon login gets nothing there; password, app and backup codes ask for the code again and are emailed to the login's inbox.
 */
import type { Page } from '@playwright/test';

import { createOwner, latestCode, userClient } from './support/api';
import { appCode, connect, CONSOLE, consoleLogin, keepCodes, mails, sealKeys, signIn, typeCode, wrongCode } from './support/consoleLogin';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

const shots = !!process.env.E2E_SHOTS;
async function picture(page: Page, name: string) {
  if (!shots) return;
  for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `e2e-results/shots/consolelogin-${name}-${size}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
}
const inside = (page: Page) => expect(id(page, 'console-tab-salons')).toBeVisible({ timeout: 30_000 });

test('the first time: password, app, ten codes, Console; then a code at each sign-in, beside a salon', async ({ page, mode }) => {
  const me = await consoleLogin();
  await page.goto(`${CONSOLE}/`);
  await expect(id(page, 'console-sign-in')).toBeVisible();
  await picture(page, '1-sign-in');
  await signIn(page, me.email, 'not-the-password');
  await expect(id(page, 'console-code-page')).toHaveCount(0);
  await expect(page.getByRole('alert').first()).toBeVisible();
  await signIn(page, me.email, me.password);
  await expect(id(page, 'console-connect-page')).toBeVisible();
  await expect(id(page, 'console-qr')).toBeVisible();
  await picture(page, '2-connect');
  const secret = await connect(page);
  await id(page, 'console-codes-show').click();
  await expect(id(page, 'console-codes')).toBeVisible();
  await picture(page, '4-backup-codes');
  const codes = await keepCodes(page);
  expect(new Set(codes).size).toBe(10);
  await inside(page);
  await picture(page, '5-console');
  expect((mails(me.id)).sort()).toEqual(['authenticator_added', 'backup_codes_made']);

  // A salon in the same browser, on the salon address: both stay signed in.
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible();
  await page.goto(`${CONSOLE}/`);
  await inside(page);

  await id(page, 'console-your-login').click();
  await expect(id(page, 'console-login-menu')).toBeVisible();
  await picture(page, '6-your-login');
  await id(page, 'console-sign-out').click();
  await signIn(page, me.email, me.password);
  await expect(id(page, 'console-code-page')).toBeVisible();
  await picture(page, '3-code');
  // Reached by its address too, the Console stays shut before the code; and the database answers nothing.
  await page.goto(`${CONSOLE}/console?tab=salons`);
  await expect(id(page, 'console-code-page')).toBeVisible();
  const half = await userClient(me.email, me.password);
  expect((await half.rpc('is_platform_admin')).data).toBe(false);
  await id(page, 'console-code').fill(wrongCode(secret));
  await id(page, 'console-code-go').click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(id(page, 'console-code-page')).toBeVisible();
  await typeCode(page, secret, 'console-code-go');
  await inside(page);
  await page.goto('/');
  await expect(id(page, 'tab-index')).toBeVisible();
});

test('password, app and new codes ask for the code again and are emailed; a lost phone is replaced', async ({ page, device }) => {
  test.slow();
  const me = await consoleLogin();
  await signIn(page, me.email, me.password);
  let secret = await connect(page);
  await id(page, 'console-codes-show').click();
  const codes = await keepCodes(page);
  await inside(page);
  const menu = async (row: string) => {
    if (!(await id(page, 'console-login-menu').isVisible())) await id(page, 'console-your-login').click();
    await id(page, `console-menu-${row}`).click();
  };

  // Password: nothing without the code, also straight at the server.
  await menu('password');
  await picture(page, '7-password');
  await id(page, 'console-new-password').fill('Another-Pass-2027');
  await expect(id(page, 'console-password-save')).toBeDisabled();
  await id(page, 'console-code').fill(wrongCode(secret));
  await id(page, 'console-password-save').click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await typeCode(page, secret, 'console-password-save');
  await inside(page);
  expect(mails(me.id)).toContain('password_changed');
  const half = await userClient(me.email, 'Another-Pass-2027');
  expect((await half.auth.updateUser({ password: 'Stolen-Pass-2027' })).error).not.toBeNull();
  const factors = await half.auth.mfa.listFactors();
  expect((await half.auth.mfa.unenroll({ factorId: factors.data!.totp[0]!.id })).error).not.toBeNull();
  expect((await half.rpc('console_new_codes')).error).not.toBeNull();

  // New codes: the old ones are over.
  await menu('codes');
  await typeCode(page, secret, 'console-codes-show');
  const fresh = await keepCodes(page);
  expect(fresh.some((c) => codes.includes(c))).toBe(false);
  await inside(page);
  expect((mails(me.id)).filter((w) => w === 'backup_codes_made')).toHaveLength(2);

  // Another app: the code of the old one first.
  await menu('app');
  await expect(id(page, 'console-allow-page')).toBeVisible();
  const old = secret;
  await typeCode(page, secret, 'console-allow-go');
  secret = await connect(page);
  expect(secret).not.toBe(old);
  await inside(page);
  expect(mails(me.id)).toContain('authenticator_changed');

  // The phone is lost: a backup code on another device, once, and a new app.
  const other = await device();
  await signIn(other, me.email, 'Another-Pass-2027');
  await id(other, 'console-lost').click();
  await expect(id(other, 'console-backup-page')).toBeVisible();
  await picture(other, '8-lost-phone');
  await id(other, 'console-backup-code').fill(codes[0]!);
  await id(other, 'console-backup-go').click();
  await expect(other.getByRole('alert').first()).toBeVisible();
  await id(other, 'console-backup-code').fill(fresh[0]!.toLowerCase());
  await id(other, 'console-backup-go').click();
  await connect(other);
  await inside(other);
  expect(mails(me.id)).toContain('backup_code_used');
});

test('five wrong codes, then an hour of waiting, also straight at the server; the inbox hears of it', async ({ page }) => {
  const me = await consoleLogin();
  await signIn(page, me.email, me.password);
  const secret = await connect(page);
  await id(page, 'console-codes-show').click();
  await keepCodes(page);
  await inside(page);
  // Somebody else who knows the password, without our pages: Supabase does not even look at a code.
  const thief = await userClient(me.email, me.password);
  const factorId = (await thief.auth.mfa.listFactors()).data!.totp[0]!.id;
  expect((await thief.auth.mfa.challenge({ factorId })).error).not.toBeNull();
  expect((await thief.auth.mfa.challengeAndVerify({ factorId, code: appCode(secret) })).error).not.toBeNull();
  for (let i = 0; i < 3; i += 1) expect((await thief.rpc('console_check_code', { p_code: wrongCode(secret) })).data).toBe('wrong');
  await id(page, 'console-your-login').click();
  await id(page, 'console-sign-out').click();
  await signIn(page, me.email, me.password);
  for (let i = 0; i < 2; i += 1) {
    await id(page, 'console-code').fill(wrongCode(secret));
    await id(page, 'console-code-go').click();
    // The page empties the box with its answer; before that the old message may still stand there.
    await expect(id(page, 'console-code')).toHaveValue('');
    await expect(page.getByText('That code is not right.')).toBeVisible();
  }
  await typeCode(page, secret, 'console-code-go');
  await expect(page.getByText('Too many wrong codes.')).toBeVisible();
  await expect(id(page, 'console-code-page')).toBeVisible();
  await picture(page, '9-wait');
  expect((await thief.rpc('console_check_code', { p_code: appCode(secret) })).data).toBe('too_many');
  expect((await thief.rpc('is_platform_admin')).data).toBe(false);
  expect(mails(me.id).filter((w) => w === 'codes_wrong')).toHaveLength(1);
});

test('a key we cannot read: the page says so and names the part of The Way Back, at the first app and at a sign-in', async ({ page }) => {
  const me = await consoleLogin();
  const says = async (where: string) => {
    await expect(page.getByText('Use part 3 of “The Way Back”')).toBeVisible();
    await expect(id(page, where)).toBeVisible();
  };
  await signIn(page, me.email, me.password);
  // The first app: found out before the salon login is taken off the Console.
  await expect(id(page, 'console-qr')).toBeVisible();
  sealKeys(me.id);
  await id(page, 'console-code').fill('123456');
  await id(page, 'console-connect-go').click();
  await says('console-qr');
  await page.reload();
  const secret = await connect(page);
  await id(page, 'console-codes-show').click();
  await keepCodes(page);
  await inside(page);
  await id(page, 'console-your-login').click();
  await id(page, 'console-sign-out').click();
  sealKeys(me.id);
  await signIn(page, me.email, me.password);
  await typeCode(page, secret, 'console-code-go');
  await says('console-code-page');
  await picture(page, '10-cannot-read');
  const thief = await userClient(me.email, me.password);
  expect((await thief.rpc('is_platform_admin')).data).toBe(false);
});

test('forgot password: the emailed code alone does not open the Console', async ({ page }) => {
  const me = await consoleLogin();
  await signIn(page, me.email, me.password);
  const secret = await connect(page);
  await id(page, 'console-codes-show').click();
  await keepCodes(page);
  await inside(page);
  await id(page, 'console-your-login').click();
  await id(page, 'console-sign-out').click();
  await id(page, 'console-forgot').click();
  await id(page, 'console-email').fill(me.email);
  await id(page, 'console-email-code-send').click();
  await expect(id(page, 'console-email-code')).toBeVisible();
  await id(page, 'console-email-code').fill(await latestCode(me.email));
  await id(page, 'console-email-code-go').click();
  await expect(id(page, 'console-code-page')).toBeVisible();
  await typeCode(page, secret, 'console-code-go');
  await expect(id(page, 'console-password-page')).toBeVisible();
  await id(page, 'console-new-password').fill('Remembered-2027');
  await typeCode(page, secret, 'console-password-save');
  await inside(page);
  expect(mails(me.id)).toContain('password_changed');
});

test('a salon login gets nothing at the Console address; every server function answers there', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await signIn(page, owner.email, owner.password);
  await expect(id(page, 'console-notice')).toBeVisible();
  await expect(id(page, 'console-sign-in')).toBeVisible();
  for (const path of ['/queue', '/sale', '/customers', '/more', '/console', '/sign-up']) {
    await page.goto(`${CONSOLE}${path}`);
    await expect(id(page, 'console-sign-in'), path).toBeVisible();
  }
  // The browser lets this address call each function (an empty question, refused by each).
  const base = process.env.E2E_SUPABASE_URL ?? 'http://localhost:54321';
  for (const name of ['correct-email', 'delete-account', 'create-checkout', 'create-staff-login', 'manage-staff-login', 'remove-staff']) {
    const status = await page.evaluate(
      async ([url, key]) => (await fetch(url!, { method: 'POST', headers: { authorization: `Bearer ${key}`, apikey: key!, 'content-type': 'application/json' }, body: '{}' })).status,
      [`${base}/functions/v1/${name}`, process.env.E2E_ANON_KEY!],
    );
    expect(status, name).toBeGreaterThanOrEqual(400);
    expect(status, name).toBeLessThan(500);
  }
});

test('30 days after signing in, the database closes the door', async ({ page }) => {
  const me = await consoleLogin();
  await signIn(page, me.email, me.password);
  const secret = await connect(page);
  await id(page, 'console-codes-show').click();
  await keepCodes(page);
  await inside(page);
  expect(appCode(secret)).toMatch(/^\d{6}$/);
  // The database answers "ended" (test 178 moves the clock); the page signs out and says why.
  await page.route('**/rest/v1/rpc/console_door*', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), ended: true } });
  });
  await page.reload();
  await expect(id(page, 'console-notice')).toContainText('30 days');
});
