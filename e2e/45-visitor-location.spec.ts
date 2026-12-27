/**
 * The app before sign-in follows the visitor (owner, 2026-10-12): it opens in the phone's language when the app has it,
 * else in the language of the country the visitor is in (by IP); a language button sits at the top. The website's own
 * language and its USD price for everyone: 58-website-pages. Vercel's country lookup (api/geo) is stood in for here.
 */
import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { id, text } from './support/ui';

async function visitFrom(page: Page, country: string) {
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));
  await page.goto('/sign-in');
}

test.describe('a phone in a language the app does not have, in Brazil', () => {
  test.use({ locale: 'de-DE', timezoneId: 'Asia/Dubai' });

  test('opens in Portuguese', async ({ page }) => {
    await visitFrom(page, 'BR');
    await expect(id(page, 'language-button')).toHaveText('PT');
  });
});

test.describe('an English phone in Brazil', () => {
  test.use({ locale: 'en-US' });

  test('stays in English: the phone language comes first', async ({ page }) => {
    await visitFrom(page, 'BR');
    await expect(id(page, 'sign-in-submit')).toHaveText('Sign In');
    await expect(id(page, 'language-button')).toHaveText('EN');
  });
});

test('the language button at the top switches the sign-in, and the sign-up keeps it', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(id(page, 'language-button')).toHaveText('EN');
  await id(page, 'language-button').click();
  await text(page, 'Français', true).click();
  await expect(id(page, 'sign-in-submit')).toHaveText('Se connecter');
  await expect(id(page, 'language-button')).toHaveText('FR');

  await id(page, 'link-sign-up').click();
  await expect(id(page, 'sign-up-submit')).toBeVisible();
  await expect(id(page, 'language-button')).toHaveText('FR');
});
