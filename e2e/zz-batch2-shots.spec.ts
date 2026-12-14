/**
 * Batch 2 review pictures (test-run branch only, never on main): a new owner sets up in Arabic, Hindi and Urdu
 * (time zones as cities, the starter lists in their language), and the sign-in emails as a mail app shows them.
 * Pictures go to e2e-results/shots/b2-*.png.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner } from './support/api';
import { MAILPIT_URL, uid } from './support/env';
import { expect, test } from './support/fixtures';
import { chooseType, field, id } from './support/ui';

const LANGS = ['ar', 'hi', 'ur'] as const;
const shot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/b2-${name}.png`, fullPage: true });

async function signUpIn(page: Page, mode: 'gents' | 'ladies', lang: string) {
  await page.addInitScript((code) => localStorage.setItem('settings.language', code), lang);
  await chooseType(page, mode);
  await id(page, 'link-sign-up').click();
  await field(page, 'name').fill('Test Owner');
  await field(page, 'email').fill(`b2-${lang}-${uid()}@e2e.test`);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
  await id(page, 'setup-next').click();
  await field(page, 'businessName').fill(`B2 ${lang} ${mode}`);
  await id(page, 'setup-next').click();
}

for (const lang of LANGS) {
  test(`b2 ${lang}: time zones as cities`, async ({ page, mode }) => {
    await signUpIn(page, mode, lang);
    await expect(id(page, 'setup-country-picked')).toBeVisible();
    await shot(page, `${mode}-${lang}-zone-country`);
    await id(page, 'setup-country-other').click();
    await id(page, 'setup-zone-search').fill('lon');
    await expect(page.locator('[data-testid="setup-zone-Europe/London"]')).toBeVisible();
    await shot(page, `${mode}-${lang}-zone-search`);
  });

  test(`b2 ${lang}: the starter lists in the owner's language`, async ({ page, mode }) => {
    test.setTimeout(180_000);
    await signUpIn(page, mode, lang);
    await id(page, 'setup-next').click(); // country: UAE
    await field(page, 'branchName').fill('Main');
    await id(page, 'setup-next').click();
    await field(page, 'openingCash').fill('500');
    await id(page, 'setup-next').click();
    await expect(id(page, 'tab-index')).toBeVisible({ timeout: 60_000 });
    for (const [route, name] of [['/services', 'services'], ['/inventory', 'inventory'], ['/settings', 'settings']] as const) {
      await page.goto(route);
      await page.waitForTimeout(2_500);
      await shot(page, `${mode}-${lang}-${name}`);
    }
    await page.goto('/');
    await id(page, 'tab-sale').click();
    await page.waitForTimeout(2_500);
    await shot(page, `${mode}-${lang}-sale`);
  });
}

test('b2 the sign-in emails as a mail app shows them', async ({ page, mode }) => {
  test.skip(mode !== 'gents', 'once is enough');
  test.setTimeout(180_000);
  for (const lang of ['en', 'ar', 'hi', 'ur'] as const) {
    const owner = await createOwner(mode);
    const { data: user } = await owner.client.auth.getUser();
    if (lang !== 'en') await admin.auth.admin.updateUserById(user.user!.id, { user_metadata: { language: lang } });
    for (const kind of ['reset', 'confirm'] as const) {
      const since = Date.now();
      if (kind === 'reset') await owner.client.auth.resetPasswordForEmail(owner.email);
      else await owner.client.auth.signInWithOtp({ email: owner.email, options: { shouldCreateUser: false } });
      let found: { Subject: string; HTML: string } | null = null;
      for (let i = 0; i < 30 && !found; i++) {
        const list = (await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${owner.email}`)}&limit=1`)).json()) as {
          messages?: { ID: string; Created: string }[];
        };
        const m = list.messages?.[0];
        if (m && new Date(m.Created).getTime() >= since - 2000) found = await (await fetch(`${MAILPIT_URL}/api/v1/message/${m.ID}`)).json();
        else await page.waitForTimeout(500);
      }
      expect(found).not.toBeNull();
      // The subject as a mail app lists it, above the email itself.
      await page.setContent(
        `<div style="font:600 15px Arial,sans-serif;padding:12px 16px;background:#E3E8EC" dir="auto">${found!.Subject.replace(/</g, '&lt;')}</div>${found!.HTML}`,
      );
      await shot(page, `email-${lang}-${kind}`);
      await page.waitForTimeout(1_500);
    }
  }
});
