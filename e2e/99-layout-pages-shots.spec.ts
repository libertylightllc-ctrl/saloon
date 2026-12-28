/** Pictures of every page after the layout fix (28 Dec 2026), for the owner: a phone and a computer. Only with E2E_SHOTS=1. */
import type { Page } from '@playwright/test';

import { deskPages, managerPages, ownerPages, petPages, staffPages, visitorPages } from './support/allPages';
import { makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { fullPets, fullSalon } from './support/fullSalon';
import { ownerOn, staffOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'pictures only');

const file = (path: string) => path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id').replace(/\/\d{4}-\d{2}-\d{2}/, '/day').replace(/^\/(receipt|r|gift|card|booking|b)\/[^?]+/, '/$1/link').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';

async function pictures(page: Page, who: string, lang: string, pages: readonly string[]) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const [i, path] of pages.entries()) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    let before = '';
    await expect.poll(async () => {
      const now = await page.evaluate(() => (document.fonts.status === 'loaded' ? [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument)].map((d) => d?.body?.innerText.trim() ?? '').join(' ') : ''));
      const still = now.length > 20 && now === before;
      before = now;
      return still;
    }, { timeout: 30_000, intervals: [400] }).toBe(true);
    for (const [width, height] of [[390, 844], [1280, 860]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      await page.screenshot({ path: `e2e-results/pages/${who}~${lang}~${String(i).padStart(2, '0')}-${file(path)}~${width}.jpg`, type: 'jpeg', quality: 70, animations: 'disabled' });
    }
  }
}

for (const part of [0, 1, 2, 3, 4]) {
  test(`owner ${part + 1}`, async ({ page, mode }) => {
    test.setTimeout(420_000);
    const s = await fullSalon(mode);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    // The computer and the phone in English; one part each in Arabic too.
    await pictures(page, `${mode}-owner${part + 1}`, 'en', ownerPages(s)[part]!);
    if (mode === 'ladies') await pictures(page, `${mode}-owner${part + 1}`, 'ar', ownerPages(s)[part]!.slice(0, 8));
  });
}

test('the other login types', async ({ page, mode, device }) => {
  test.skip(mode !== 'ladies', 'one look');
  test.setTimeout(420_000);
  const s = await fullSalon(mode);
  for (const [who, login, pages] of [['stylist', s.stylist, staffPages], ['desk', s.front, deskPages], ['manager', s.manager, managerPages]] as const) {
    const on = who === 'stylist' ? page : await device();
    await staffOn(on, mode, s.owner.code, login.username, login.password);
    await pictures(on, who, 'en', pages);
  }
});

test('customers, the first pages, pets and the Console', async ({ page, mode, device }) => {
  test.skip(mode !== 'gents', 'one look');
  test.setTimeout(420_000);
  const s = await fullSalon(mode);
  await page.goto('/sign-in');
  await pictures(page, 'visitor', 'en', visitorPages(s, 'en'));
  const p = await fullPets();
  const pets = await device();
  await ownerOn(pets, 'pets', p.owner.email, p.owner.password);
  await pictures(pets, 'pets', 'en', petPages(p, 'en'));
  await makePlatformAdmin(s.owner.email);
  const console = await device();
  await ownerOn(console, mode, s.owner.email, s.owner.password);
  await pictures(console, 'console', 'en', ['/console']);
});
