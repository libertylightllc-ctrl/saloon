/**
 * Three small fixes after Release 6A (25 Dec 2026): an owner adds a Pet Grooming branch under the same login; signing
 * up again with a used email says how; an open page moves to the app's new version by itself, never in a sale or a form.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { field, id, idStarts, openMore, ownerOn, snap, tab, text } from './support/ui';

test('an owner adds a Pet Grooming branch under the same login and opens it', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'branches');
  await id(page, 'branch-add').click();
  await id(page, 'branch-new-name').fill('Pets Corner');
  await id(page, 'branch-new-mode-pets').click();
  await id(page, 'branch-new-save').click();
  await expect(text(page, 'Added Pets Corner')).toBeVisible();
  await expect(id(page, 'branch-Pets Corner')).toContainText('Pet Grooming Salon');
  const { data: services } = await admin.from('services').select('name').eq('business_id', owner.businessId).eq('for_pets', true).order('name');
  expect(services!.map((s) => s.name)).toEqual(['Bath', 'De-shedding', 'Ear Cleaning', 'Full Groom', 'Nail Trim']);

  await id(page, 'branch-open-Pets Corner').click();
  await expect(text(page, /Pets Corner ·/)).toBeVisible();
  await tab(page, 'sale');
  await expect(text(page, 'Full Groom').first()).toBeVisible();
});

test('signing up again with a used email says to sign in and add a branch', async ({ page, mode }) => {
  const owner = await createOwner('gents');
  await page.goto('/sign-up');
  await field(page, 'name').fill('Same Owner');
  await field(page, 'email').fill(owner.email);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'sign-up-add-branch')).toHaveText('Already have a Saloqo account? Sign in and add a branch.');
  await snap(page, 'update-sign-up', mode);
});

/** The page runs version "old" and the website has "new"; coming back to the tab makes it look. */
async function newVersion(page: Page) {
  await page.route('**/version.json', (r) => r.fulfill({ json: { version: 'new' } }));
  await page.evaluate(() => {
    let meta = document.querySelector('meta[name="app-version"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'app-version');
      document.head.append(meta);
    }
    meta.setAttribute('content', 'old');
    (window as unknown as { samePage?: boolean }).samePage = true;
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
const samePage = (page: Page) => page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage === true);

test('a new version: an idle Home reloads by itself, once', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await newVersion(page);
  await expect.poll(() => samePage(page).catch(() => true), { timeout: 40_000 }).toBe(false);
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  // The old page came back (as here): no second reload by itself, the bar instead.
  await newVersion(page);
  await expect(id(page, 'update-bar')).toBeVisible();
  await page.waitForTimeout(13_000);
  expect(await samePage(page)).toBe(true);
});

test('a new version never reloads a sale or a form; the bar asks once more before anything is lost', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'sale');
  await page.locator('[data-testid^="tile-"][data-testid$="-add"]').first().click();
  await expect(id(page, 'basket-total')).not.toHaveText(/ 0\.00/);
  const total = await id(page, 'basket-total').innerText();
  await newVersion(page);
  await expect(id(page, 'update-bar')).toHaveText('New version ready, tap to update');
  await page.waitForTimeout(13_000); // longer than the quiet time a reload waits for
  expect(await samePage(page)).toBe(true);
  await expect(id(page, 'basket-total')).toHaveText(total);
  await snap(page, 'update-bar-sale', mode);
  // From another tab the basket is still there: still no reload.
  await tab(page, 'more');
  await page.waitForTimeout(13_000);
  expect(await samePage(page)).toBe(true);

  // A tap asks once more; Later keeps the sale.
  await id(page, 'update-bar').click();
  await expect(text(page, 'What is open here and not saved will be lost.')).toBeVisible();
  await id(page, 'update-later').click();
  expect(await samePage(page)).toBe(true);

  // A form filled by tapping only, opened while the website already has a newer version: it stays on its own address.
  await page.goto('/appointment/new');
  await idStarts(page, 'pick-service-').first().click({ timeout: 30_000 });
  await newVersion(page);
  await expect(id(page, 'update-bar')).toBeVisible();
  await page.waitForTimeout(13_000);
  expect(await samePage(page)).toBe(true);
  expect(new URL(page.url()).pathname).toBe('/appointment/new');
  await id(page, 'update-bar').click();
  await id(page, 'update-now').click();
  await expect.poll(() => samePage(page).catch(() => true), { timeout: 20_000 }).toBe(false);
});
