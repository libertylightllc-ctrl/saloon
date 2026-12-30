/** The Console's own address in tests: http://console.localhost, a login without a salon, and an authenticator app of our own. */
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';

import type { Page } from '@playwright/test';

import { admin } from './api';
import { uid } from './env';
import { expect } from './fixtures';
import { id } from './ui';

export const CONSOLE = `http://console.localhost:${process.env.E2E_PORT ?? 8081}`;

/** The six numbers an authenticator app shows now (RFC 6238: SHA-1, 30 seconds). */
export function appCode(secret: string, at = Date.now()): string {
  const bits = [...secret.replace(/\s/g, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac('sha1', key).update(step).digest();
  const from = mac[19]! & 15;
  return String((mac.readUInt32BE(from) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** A number the app does not show now, a moment ago or in a moment. */
export function wrongCode(secret: string): string {
  const near = [-60_000, -30_000, 0, 30_000, 60_000].map((ms) => appCode(secret, Date.now() + ms));
  return ['111111', '222222', '333333', '444444', '555555', '666666'].find((c) => !near.includes(c))!;
}

export async function consoleLogin(): Promise<{ id: string; email: string; password: string }> {
  const email = `console-${uid()}@e2e.test`;
  const password = `Console-${uid()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  await admin.from('platform_admins').insert({ user_id: data.user.id, second_step: true }).throwOnError();
  return { id: data.user.id, email, password };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${CONSOLE}/`);
  await id(page, 'console-email').fill(email);
  await id(page, 'console-password').fill(password);
  await id(page, 'console-sign-in-go').click();
}

export async function typeCode(page: Page, secret: string, go: string) {
  await id(page, 'console-code').fill(appCode(secret));
  await id(page, go).click();
}

/** The app's key from the page, typed back as its first code. */
export async function connect(page: Page): Promise<string> {
  await expect(id(page, 'console-qr')).toBeVisible();
  const secret = (await id(page, 'console-secret').innerText()).replace(/\s/g, '');
  await typeCode(page, secret, 'console-connect-go');
  return secret;
}

export async function keepCodes(page: Page): Promise<string[]> {
  const codes = (await id(page, 'console-codes').innerText()).split(/\s+/).filter(Boolean);
  await expect(id(page, 'console-codes-done')).toBeDisabled();
  await id(page, 'console-codes-kept').click();
  await id(page, 'console-codes-done').click();
  return codes;
}

function inDatabase(sql: string): string[] {
  return execFileSync('docker', ['exec', 'supabase_db_salon-app', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql]).toString().split('\n').filter(Boolean);
}

/**
 * What was written down to be emailed to this inbox, in order. Read in the database itself: no login may read this list, and the
 * email function takes the new ones away within a moment.
 */
export function mails(user: string): string[] {
  if (!/^[0-9a-f-]{36}$/.test(user)) throw new Error('not a login');
  const sql = `select what from public.console_login_events where user_id = '${user}' order by created_at, what`;
  return inDatabase(sql);
}

/** As if Supabase kept the keys of this login's apps in a form we cannot read. */
export function sealKeys(user: string) {
  if (!/^[0-9a-f-]{36}$/.test(user)) throw new Error('not a login');
  // The guard lets no key be swapped, so the test gives itself the permit for a moment.
  const permit = `delete from public.console_login_permits where user_id = '${user}'`;
  inDatabase(`${permit};
    insert into public.console_login_permits (user_id, what, session_id, until) values ('${user}', 'authenticator', gen_random_uuid(), now() + interval '1 minute');
    update auth.mfa_factors set secret = '{"key_id":"k1","alg":"aes-gcm-hkdf"}' where user_id = '${user}';
    ${permit}`);
}
