/**
 * The old price list per currency (still-open brief of 29 Nov 2026, Part 2.1). Its block is not on the console any more
 * (owner, 26 Dec 2026: only Plans & Prices), but its prices stay in the database: a salon in a priced currency is billed
 * in it, Changes says what changed, and taken off the list again it is back on USD.
 *
 * The list is one for the whole platform and every other test bills in AED or USD: this one changes only GBP (no other
 * test has a GBP salon), runs once (gents), and leaves GBP off the list at the end.
 */
import { createOwner, makePlatformAdmin, userClient, type Country } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

const UK: Country = {
  country_code: 'GB',
  currency: 'GBP',
  timezone: 'Europe/London',
  tax_name: 'VAT',
  tax_rate_bps: 0,
};

test('GBP has a price: a UK salon is billed in pounds, Changes shows it, and it can be taken off', async ({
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

    // GBP gets its prices. The console shows no price list per currency any more, only Plans & Prices.
    const { error } = await office.rpc('admin_set_price', {
      p_currency: 'GBP',
      p_lengths: {
        '1': { branch_minor: 1200, login_minor: 250 },
        '6': { branch_minor: 6480, login_minor: 1350 },
        '12': { branch_minor: 12000, login_minor: 2500 },
      },
      p_reason: 'UK launch',
    });
    if (error) throw error;
    await ownerOn(page, mode, platform.email, platform.password);
    await page.goto('/console?tab=settings');
    await expect(id(page, 'console-terms')).toBeVisible();
    await expect(id(page, 'console-price-GBP')).toHaveCount(0);

    // Changes: what was added, and why.
    await id(page, 'console-tab-audit').click();
    const change = page
      .locator('[data-testid="audit-settings:prices"]')
      .filter({ hasText: 'UK launch' })
      .first();
    await expect(change).toContainText(
      /Prices, GBP: added \(1 Month: GBP.12\.00 a branch, GBP.2\.50 each extra login/,
    );

    // The UK salon is now billed in pounds: 12 months at GBP 120.
    await salon.reload();
    await id(salon, 'plan-months-12').click();
    await expect(id(salon, 'plan-total')).toContainText(/GBP.120\.00/);

    // Taken off again: the salon is back on USD.
    await takeOff();
    await salon.reload();
    await id(salon, 'plan-months-1').click();
    await expect(id(salon, 'plan-total')).toContainText('USD');
  } finally {
    await takeOff();
  }
});
