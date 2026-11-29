/**
 * Terms and consents (still-open brief of 29 Nov 2026, Part 3.4). An owner whose last accepted terms are older than
 * the current ones is asked to accept at sign-in, with the two optional ticks; Profile then shows and changes the
 * choices; the console shows the salon owner's records. A staff login is never asked. The terms date itself is one for
 * the whole platform and is not changed here (supabase/tests/114_consents.test.sql checks that).
 */
import { admin, createOwner, createStaff, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, staffOn, text } from './support/ui';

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
  await expect(id(page, 'profile-consents')).toContainText('WhatsApp messages to +971501234567');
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
  await page.goto('/console?tab=settings');
  await expect(id(page, 'console-terms-current')).toContainText('Current terms: 29 Nov 2026 · accepted by');
  await expect(text(page, 'Ask everyone to accept')).toBeVisible();
});
