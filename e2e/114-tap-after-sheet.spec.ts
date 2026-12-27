/**
 * A tap right after a list closes counts, and the page stays where the person scrolled it (Dec 2026). Before, the closing
 * list held the keyboard focus for a third of a second and then gave it back to its button, which moved the page.
 */
import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { id, text } from './support/ui';

/** Opens the language list at the top of the sign-up and closes it again (no language change, so nothing else moves). */
async function openAndClose(page: Page) {
  await id(page, 'language-button').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
}

/** Puts the card in the middle of the screen, as a quick swipe would, and gives its middle. */
async function bringIntoView(page: Page, testId: string) {
  return id(page, testId).evaluate((node) => {
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = node.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });
}

for (const wait of [0, 80, 160, 240, 320]) {
  test(`a tap ${wait} ms after the list closes counts`, async ({ page, mode }) => {
    await page.goto('/sign-up');
    await openAndClose(page);
    const at = await bringIntoView(page, `salon-type-${mode === 'gents' ? 'ladies' : 'gents'}`);
    await page.waitForTimeout(wait);
    // A finger stays down for about a tenth of a second.
    await page.mouse.click(at.x, at.y, { delay: 100 });
    await expect(id(page, `salon-type-${mode === 'gents' ? 'ladies' : 'gents'}`)).toHaveAttribute('aria-checked', 'true');
  });
}

test('the page stays where it was scrolled after the list closes', async ({ page, mode }) => {
  await page.goto('/sign-up');
  await openAndClose(page);
  const at = await bringIntoView(page, `salon-type-${mode === 'gents' ? 'ladies' : 'gents'}`);
  await page.waitForTimeout(600);
  const now = await id(page, `salon-type-${mode === 'gents' ? 'ladies' : 'gents'}`).boundingBox();
  expect(Math.abs(now!.y + now!.height / 2 - at.y)).toBeLessThan(3);
});

test('closing gives the focus back to the button that opened the list, at once', async ({ page }) => {
  await page.goto('/sign-up');
  await openAndClose(page);
  await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);
  await expect(id(page, 'language-button')).toBeFocused();
  await id(page, 'language-button').click();
  await text(page, 'Français', true).click();
  await expect(id(page, 'language-button')).toHaveText('FR');
  await expect(id(page, 'language-button')).toBeFocused();
});
