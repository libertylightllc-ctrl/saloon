/**
 * The price list in Settings (still-open brief of 29 Nov 2026, Part 2.1): a platform owner prices a currency that was
 * not on the list (6 and 12 months filled from the monthly price), with a reason; Changes says what changed; a salon
 * in that currency is then billed in it (before, in USD); taken off the list again, it is back on USD.
 *
 * The list is one for the whole platform and every other test bills in AED or USD: this one changes only GBP (no other
 * test has a GBP salon), runs once (gents), and leaves GBP off the list at the end.
 */
import { createOwner, makePlatformAdmin, userClient, type Country } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, text } from './support/ui';

const UK: Country = {
  country_code: 'GB',
  currency: 'GBP',
  timezone: 'Europe/London',
  tax_name: 'VAT',
  tax_rate_bps: 0,
};

test('a platform owner prices GBP: a UK salon is billed in pounds, Changes shows it, and it can be taken off', async ({
  page,
  mode,
  device,
}) => {
  test.skip(mode === 'ladies', 'one price list for the whole platform: changed once');
  const uk = await createOwner(mode, { plan: false, country: UK });
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await userClient(platform.email, platform.password);
  const takeOff = () =>
    office.rpc('admin_set_price', {
      p_currency: 'GBP',
      p_lengths: null as unknown as string,
      p_reason: 'Browser test: GBP off',
    });
  await takeOff();
  try {
    // Not on the list yet: the UK salon's plan is in USD.
    const salon = await device();
    await ownerOn(salon, mode, uk.email, uk.password);
    await salon.goto('/plan');
    await id(salon, 'plan-months-1').click();
    await expect(id(salon, 'plan-total')).toContainText('USD');

    // The platform owner adds GBP.
    await ownerOn(page, mode, platform.email, platform.password);
    await page.goto('/console?tab=settings');
    await expect(id(page, 'console-price-AED-1')).toHaveText(
      /^1 month: AED.50\.00 a branch · AED.10\.00 each extra login$/,
    );
    await expect(id(page, 'console-price-GBP')).toContainText(
      'Not on the list: salons using it are billed in USD',
    );
    await id(page, 'console-price-edit-GBP').click();
    await id(page, 'console-price-1-branch').fill('12');
    await id(page, 'console-price-1-login').fill('2.50');
    await id(page, 'console-price-fill').click();
    await expect(id(page, 'console-price-6-branch')).toHaveValue('64.80');
    await expect(id(page, 'console-price-12-login')).toHaveValue('25.00');
    await expect(id(page, 'console-price-save')).toBeDisabled();
    await id(page, 'console-price-reason').fill('UK launch');
    await id(page, 'console-price-save').click();
    await expect(text(page, 'GBP prices saved')).toBeVisible();
    await expect(id(page, 'console-price-GBP-12')).toHaveText(
      /^12 months: GBP.120\.00 a branch · GBP.25\.00 each extra login$/,
    );

    // Changes: what was added, and why.
    await id(page, 'console-tab-audit').click();
    const change = page
      .locator('[data-testid="audit-settings:prices"]')
      .filter({ hasText: 'UK launch' })
      .first();
    await expect(change).toContainText(
      /Prices, GBP: added \(1 month: GBP.12\.00 a branch, GBP.2\.50 each extra login/,
    );

    // The UK salon is now billed in pounds: 12 months at GBP 120.
    await salon.reload();
    await id(salon, 'plan-months-12').click();
    await expect(id(salon, 'plan-total')).toContainText(/GBP.120\.00/);

    // Taken off again (a reason is needed): the salon is back on USD.
    await page.goto('/console?tab=settings');
    await id(page, 'console-price-edit-GBP').click();
    await expect(id(page, 'console-price-remove')).toBeDisabled();
    await id(page, 'console-price-reason').fill('Not selling in the UK yet');
    await id(page, 'console-price-remove').click();
    await expect(text(page, 'GBP taken off the list')).toBeVisible();
    await expect(id(page, 'console-price-GBP')).toContainText('Not on the list');
    await salon.reload();
    await id(salon, 'plan-months-1').click();
    await expect(id(salon, 'plan-total')).toContainText('USD');
  } finally {
    await takeOff();
  }
});
