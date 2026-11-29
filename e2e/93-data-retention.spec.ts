/**
 * Settings → Data (still-open brief of 29 Nov 2026, Part 3.3): where the data is stored, and how many months a closed
 * salon's data is kept before it is deleted. A platform owner changes it with a reason; Changes says so.
 *
 * The setting is one for the whole platform: this test runs once (gents) and puts it back at the end. The daily job
 * that asks for the deletions is checked by the database tests (supabase/tests/113_data_retention.test.sql).
 */
import { createOwner, makePlatformAdmin, userClient } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, text } from './support/ui';

test('a platform owner sees where data is stored and keeps closed salons’ data longer', async ({ page, mode }) => {
  test.skip(mode === 'ladies', 'one setting for the whole platform: changed once');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const office = await userClient(platform.email, platform.password);
  const { data, error } = await office.rpc('admin_data_settings');
  expect(error).toBeNull();
  const before = (data as unknown as { retention_months: number }).retention_months;
  const other = before === 24 ? 18 : 24;
  try {
    await ownerOn(page, mode, platform.email, platform.password);
    await page.goto('/console?tab=settings');
    await expect(id(page, 'console-data-region')).toHaveText('Where it is stored: Seoul, South Korea (ap-northeast-2)');
    await expect(id(page, 'console-data-settings')).toContainText(`kept for ${before} months after it closes`);
    await id(page, 'console-retention-months').fill(String(other));
    await expect(id(page, 'console-retention-save')).toBeDisabled();
    await id(page, 'console-retention-reason').fill('Browser test: kept longer');
    await id(page, 'console-retention-save').click();
    await expect(text(page, `Saved: kept for ${other} months`)).toBeVisible();
    await expect(id(page, 'console-data-settings')).toContainText(`kept for ${other} months after it closes`);

    await page.goto('/console?tab=audit');
    await expect(id(page, 'audit-settings:retention').first()).toContainText(
      `Closed salons’ data kept for ${other} months (was ${before}) · Browser test: kept longer`,
    );
  } finally {
    await office.rpc('admin_set_retention', { p_months: before, p_reason: 'Browser test: put back' });
  }
});
