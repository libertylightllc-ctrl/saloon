/**
 * Terms and consents (still-open brief of 29 Nov 2026, Part 3.4). An owner whose last accepted terms are older than
 * the current ones is asked to accept at sign-in, with the two optional ticks; Profile then shows and changes the
 * choices; the console shows the salon owner's records. A staff login is never asked. The terms date itself is one for
 * the whole platform and is not changed here (supabase/tests/114 and 179 check that).
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn, text } from './support/ui';

/** Pictures for the owner, on a phone and a computer; only when asked for. */
async function picture(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return;
  const before = page.viewportSize();
  for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
    await page.setViewportSize({ width, height });
    const box = id(page, name === 'records' ? 'console-consents' : 'console-terms-confirm');
    if (await box.count()) await box.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `e2e-results/shots/dates-${name}-${size}.png` });
  }
  if (before) await page.setViewportSize(before);
}

test('an owner accepts the new terms at sign-in and changes a choice in Profile; staff are never asked', async ({ page, mode, device }) => {
  const salon = await createOwner(mode);
  const user = (await salon.client.auth.getUser()).data.user!.id;
  // Her number for WhatsApp (as given at sign-up), and older terms accepted last: the current ones wait for her.
  const { error: phoneError } = await admin.from('owner_contacts').insert({ user_id: user, phone: '+971501234567', whatsapp_ok: false });
  if (phoneError) throw phoneError;
  const { error: oldError } = await admin.from('consents').insert({ user_id: user, kind: 'terms', granted: true, version: '2026-01-01', source: 'sign_in' });
  if (oldError) throw oldError;

  await ownerOn(page, mode, salon.email, salon.password);
  await expect(id(page, 'terms-check')).toContainText('We have updated our terms');
  await expect(id(page, 'terms-check')).toContainText('changed on 29 November 2026');
  await expect(id(page, 'terms-check-whatsapp')).toHaveAttribute('aria-checked', 'false');
  await id(page, 'terms-check-whatsapp').click();
  await id(page, 'terms-check-marketing').click();
  await id(page, 'terms-check-accept').click();
  await expect(id(page, 'terms-check')).toHaveCount(0);

  // Profile: both yes, since today; marketing switched off again.
  await page.goto('/profile');
  await expect(id(page, 'profile-consents')).toContainText('WhatsApp Messages To +971501234567');
  await expect(id(page, 'profile-consent-terms')).toContainText('You accepted the terms of 29 Nov 2026 on');
  // Both yes: each says since when.
  await expect(id(page, 'profile-consents').getByText(/^Yes since /)).toHaveCount(2);
  await id(page, 'profile-consent-marketing').click();
  await expect(id(page, 'profile-consents').getByText(/^Yes since /)).toHaveCount(1);
  const { data: rows } = await admin.from('consents').select('kind, granted, source').eq('user_id', user).order('created_at');
  expect(rows!.map((r) => `${r.kind} ${r.granted} ${r.source}`)).toEqual([
    'terms true sign_up',
    'terms true sign_in',
    'terms true sign_in',
    'whatsapp true sign_in',
    'marketing true sign_in',
    'marketing false profile',
  ]);

  // Signed in again: nothing to accept.
  const again = await device();
  await ownerOn(again, mode, salon.email, salon.password);
  await expect(id(again, 'tab-index')).toBeVisible();
  await expect(id(again, 'terms-check')).toHaveCount(0);

  // A staff login is never asked.
  const cashier = await createStaff(salon, 'cashier');
  const till = await device();
  await staffOn(till, mode, salon.code, cashier.username, cashier.password);
  await expect(id(till, 'terms-check')).toHaveCount(0);

});

test('the console shows a salon owner’s terms and choices, with each record', async ({ page, mode }) => {
  const salon = await createOwner(mode);
  const user = (await salon.client.auth.getUser()).data.user!.id;
  const { error: phoneError } = await admin.from('owner_contacts').insert({ user_id: user, phone: '+971501234567', whatsapp_ok: false });
  if (phoneError) throw phoneError;
  // At sign-in: the terms, WhatsApp yes; then in Profile: marketing yes, then no.
  const { data: version } = await salon.client.rpc('terms_version');
  for (const step of [
    () => salon.client.rpc('accept_terms', { p_version: version!, p_whatsapp: true }),
    () => salon.client.rpc('set_my_consent', { p_kind: 'marketing', p_granted: true }),
    () => salon.client.rpc('set_my_consent', { p_kind: 'marketing', p_granted: false }),
  ]) {
    const { error } = await step();
    if (error) throw error;
  }

  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=salons');
  await id(page, 'console-salon-search').fill(salon.code);
  await id(page, `admin-salon-${salon.code}`).click();
  const owner = page.locator('[data-testid^="console-consent-"]').filter({ hasText: 'Accepted the terms of 29 Nov 2026' }).first();
  await expect(owner).toContainText('WhatsApp: yes, since');
  await expect(owner).toContainText('Marketing emails: no');
  await owner.locator('[data-testid^="console-consent-records-"]').click();
  await expect(id(page, 'console-consent-record').first()).toContainText('Marketing emails: no · in Profile');
  await expect(id(page, 'console-consent-record')).toHaveCount(5);
  await expect(id(page, 'console-consent-record').nth(3)).toContainText('Accepted: terms of 29 Nov 2026, privacy page of 29 Nov 2026');
  await picture(page, 'records');
  await page.goto('/console?tab=settings');
  await expect(id(page, 'console-terms-updated')).toContainText('Terms Of Use: last updated 29 Nov 2026');
  await expect(id(page, 'console-privacy-updated')).toContainText('Privacy Policy: last updated 29 Nov 2026');
  await expect(id(page, 'console-terms-current')).toContainText('Accept again since 29 Nov 2026 · accepted by');

  // A small change: the line that says what counts as small, one question. An important one: two questions. Neither is saved:
  // the dates are one for the whole platform (supabase/tests/179_split_dates.test.sql saves them).
  const today = new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10);
  await expect(id(page, 'console-terms-set')).toBeDisabled();
  await id(page, 'console-terms-page-privacy').click();
  await id(page, 'console-terms-small').click();
  await expect(id(page, 'console-terms-kind-hint')).toContainText('Not sure? Ask the lawyer first.');
  await id(page, 'console-terms-date').fill(today);
  await id(page, 'console-terms-reason').fill('A clearer sentence about reminders');
  await id(page, 'console-terms-set').click();
  await expect(id(page, 'console-terms-confirm')).toContainText('Nobody is asked to accept again.');
  await picture(page, 'small');
  await id(page, 'console-terms-important').click();
  await expect(id(page, 'console-terms-confirm')).toHaveCount(0);
  await id(page, 'console-terms-set').click();
  await expect(id(page, 'console-terms-confirm')).toContainText('every owner will be asked to accept');
  await picture(page, 'important-1');
  await id(page, 'console-terms-yes').click();
  await expect(id(page, 'console-terms-confirm')).toContainText('Are you sure?');
  await picture(page, 'important-2');
  await id(page, 'console-terms-no').click();
  await expect(id(page, 'console-terms-confirm')).toHaveCount(0);
  await expect(id(page, 'console-terms-current')).toContainText('Accept again since 29 Nov 2026');
});

test('each page shows its own "Last updated", to anyone', async ({ page }) => {
  await page.route('**/rest/v1/rpc/legal_dates', (route) => route.fulfill({ json: { terms: '2026-12-29', privacy: '2026-12-30' } }));
  await page.goto('/terms');
  await expect(text(page, 'Last updated 29 December 2026')).toBeVisible();
  await picture(page, 'terms-page');
  await page.goto('/privacy');
  await expect(text(page, 'Last updated 30 December 2026')).toBeVisible();
  await picture(page, 'privacy-page');
  await page.unroute('**/rest/v1/rpc/legal_dates');
  await page.goto('/privacy');
  await expect(text(page, 'Last updated 29 November 2026')).toBeVisible();
});
