/**
 * Settings → Tax (still-open brief of 29 Nov 2026, Part 2.3): a platform owner adds a VAT rate for a country, with a
 * reason; the country's name shows beside its code; Changes says what was added and why.
 *
 * The tax settings are one for the whole platform: this test changes only New Zealand (no other test uses it), runs
 * once (gents), and puts the settings back as they were at the end. Registering for VAT needs the company's TRN,
 * which another test changes, so the database tests check that part (supabase/tests/106_tax_settings.test.sql).
 */
import { createOwner, makePlatformAdmin, userClient } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, text } from './support/ui';

type Tax = { vat_registered: boolean; rates: { country_code: string; rate_bps: number }[] };

test('a platform owner adds a VAT rate for New Zealand, and Changes shows it', async ({ page, mode }) => {
  test.skip(mode === 'ladies', 'one set of tax settings for the whole platform: changed once');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await userClient(platform.email, platform.password);
  const { data, error } = await office.rpc('admin_tax');
  expect(error).toBeNull();
  const before = data as unknown as Tax;
  const rates = before.rates.filter((r) => r.country_code !== 'NZ');
  const putBack = () =>
    office.rpc('admin_set_tax', {
      p_registered: before.vat_registered,
      p_rates: rates as unknown as string,
      p_reason: 'Browser test: tax back',
    });
  await putBack();
  try {
    await ownerOn(page, mode, platform.email, platform.password);
    await page.goto('/console?tab=settings');
    await expect(id(page, 'console-tax')).toBeVisible();
    const row = rates.length;
    await id(page, 'console-tax-add').click();
    await id(page, `console-tax-country-${row}`).fill('nz');
    await id(page, `console-tax-percent-${row}`).fill('15');
    await expect(id(page, `console-tax-rate-${row}`)).toContainText('New Zealand');
    await expect(id(page, 'console-tax-save')).toBeDisabled();
    await id(page, 'console-tax-reason').fill('NZ rate');
    await id(page, 'console-tax-save').click();
    await expect(text(page, 'Tax settings saved')).toBeVisible();

    // Changes: what was added, and why.
    await id(page, 'console-tab-audit').click();
    const change = page.locator('[data-testid="audit-settings:tax"]').filter({ hasText: 'NZ rate' }).first();
    await expect(change).toContainText('Tax: NZ 15% added · NZ rate');
  } finally {
    await putBack();
  }
});
