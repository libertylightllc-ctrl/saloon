/**
 * The website follows the visitor (owner, 2026-10-12): it opens in the phone's language when the app has it, else in
 * the language of the country the visitor is in (by IP); the price is USD wherever the visitor is (global pricing
 * brief of 12 Dec 2026, A2); a language button sits at the top. Vercel's country lookup (api/geo) is stood in for here.
 */
import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { id, text } from './support/ui';

async function visitFrom(page: Page, country: string) {
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));
  await page.goto('/');
}

test.describe('a phone in a language the app does not have, in Brazil', () => {
  test.use({ locale: 'de-DE', timezoneId: 'Asia/Dubai' });

  test('opens in Portuguese, with the website\'s USD price whatever the clock says', async ({
    page,
  }) => {
    await visitFrom(page, 'BR');
    await expect(id(page, 'landing-sign-in')).toHaveText('Entrar');
    await expect(id(page, 'language-button')).toHaveText('PT');
    await expect(id(page, 'landing-price')).toHaveText('USD 13.99');
  });
});

test.describe('an English phone in Brazil', () => {
  test.use({ locale: 'en-US' });

  test('stays in English: the phone language comes first', async ({ page }) => {
    await visitFrom(page, 'BR');
    await expect(id(page, 'landing-sign-in')).toHaveText('Sign In');
  });
});

test.describe('a visitor in the UAE', () => {
  test.use({ timezoneId: 'Asia/Dubai' });

  test('sees the same USD price as everyone, never AED', async ({ page }) => {
    await visitFrom(page, 'AE');
    await expect(id(page, 'landing-price')).toHaveText('USD 13.99');
    await expect(id(page, 'landing-pricing')).not.toContainText('AED');
  });
});

test('the language button at the top switches the site, and sign-in has it too', async ({
  page,
  mode,
}) => {
  await page.goto('/');
  await expect(id(page, 'language-button')).toHaveText('EN');
  await id(page, 'language-button').click();
  await text(page, 'Français', true).click();
  await expect(id(page, 'landing-sign-in')).toHaveText('Se connecter');
  await expect(id(page, 'language-button')).toHaveText('FR');
  // The list fades for a quarter of a second, then gives the focus back to its button; a tap in that moment can be lost.
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  await expect(id(page, 'language-button')).toBeFocused();

  await id(page, `welcome-${mode}`).click();
  await expect(id(page, 'sign-in-submit')).toBeVisible();
  await expect(id(page, 'language-button')).toHaveText('FR');
});
