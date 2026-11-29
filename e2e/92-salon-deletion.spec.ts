/**
 * Deleting a closed salon's data (still-open brief of 29 Nov 2026, Part 3.2). From the salon's sheet, with a reason and
 * the salon's code typed: its data is deleted 30 days later and its owner is emailed now; "Keep data" calls it off.
 * Then, 30 days on, the scheduled job deletes everything of the salon, its stored files too, and Changes keeps one line
 * with the code and the date. Made-up names.
 */
import { admin, createOwner, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, text } from './support/ui';

const DAY = 86_400_000;

test('a platform owner closes a salon, asks for its data to be deleted, then keeps it', async ({ page, mode }) => {
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const salon = await createOwner(mode);
  const ownerUser = (await salon.client.auth.getUser()).data.user!.id;

  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=salons');
  await id(page, 'console-salon-search').fill(salon.code);
  const row = id(page, `admin-salon-${salon.code}`);
  await row.click();
  // Open salons have no delete.
  await expect(id(page, 'console-data')).toBeVisible();
  await expect(id(page, 'console-salon-deletion')).toHaveCount(0);
  await id(page, 'console-close-reason').fill('Asked to stop');
  await id(page, 'console-close-salon').click();
  await expect(row).toContainText('Closed on');
  await row.click();

  // A reason, then the code typed.
  await expect(id(page, 'console-data-delete')).toBeDisabled();
  await id(page, 'console-data-reason').fill('The owner asked by email');
  await id(page, 'console-data-delete').click();
  await expect(id(page, 'console-data-delete-confirm')).toContainText('in 30 days?');
  await id(page, 'console-data-delete-type').fill(`${salon.code}x`);
  await expect(id(page, 'console-data-delete-yes')).toBeDisabled();
  await id(page, 'console-data-delete-type').fill(salon.code.toUpperCase());
  await id(page, 'console-data-delete-yes').click();
  await expect(text(page, /^The data will be deleted on /)).toBeVisible();
  await expect(id(page, 'console-salon-deletion-date')).toHaveText(/^Its data will be deleted on \d{1,2} \w+ \d{4}\.$/);
  await expect(id(page, 'console-salon-deletion')).toContainText('The owner was emailed.');
  const { data: asked } = await admin.from('salon_deletions').select('delete_after').eq('business_id', salon.businessId).is('ended_at', null).single();
  const days = (new Date(asked!.delete_after).getTime() - Date.now()) / DAY;
  expect(days).toBeGreaterThan(29.9);
  expect(days).toBeLessThan(30.1);
  const { count } = await admin.from('owner_emails').select('id', { count: 'exact', head: true }).eq('user_id', ownerUser).eq('kind', 'salon_delete');
  expect(count).toBe(1);

  // Kept: nothing waits any more; asked again.
  await id(page, 'console-data-reason').fill('Changed their mind');
  await id(page, 'console-data-keep').click();
  await expect(text(page, 'Data kept: nothing will be deleted')).toBeVisible();
  await expect(id(page, 'console-data-delete')).toBeVisible();
  await expect(id(page, 'console-salon-deletion-date')).toHaveCount(0);

  // Changes: asked, then kept.
  await page.goto('/console?tab=audit');
  await expect(id(page, 'audit-salon:delete_data').first()).toContainText('all data to be deleted on');
  await expect(id(page, 'audit-salon:delete_data').first()).toContainText('The owner asked by email');
  await expect(id(page, 'audit-salon:keep_data').first()).toContainText('data kept, the deleting called off · Changed their mind');
});

test('30 days later the scheduled job deletes the salon, its files too, and Changes keeps its code and the date', async ({ page, mode }) => {
  // The local stack runs the scheduled job from another folder; GitHub's run uses this one.
  test.skip(!process.env.CI, 'checked on GitHub, where the job runs from this code');
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const salon = await createOwner(mode);
  const { error: closeError } = await platform.client.rpc('admin_close_salon', { p_business: salon.businessId, p_note: 'Asked to stop' });
  if (closeError) throw closeError;
  const { error: askError } = await platform.client.rpc('admin_delete_salon_data', {
    p_business: salon.businessId,
    p_reason: 'The owner asked by email',
    p_confirm: salon.code,
  });
  if (askError) throw askError;
  // A receipt photo (the bucket takes pictures only; the blob carries its type).
  const file = `${salon.businessId}/expenses/e2e-receipt.jpg`;
  const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])], { type: 'image/jpeg' });
  const { error: upError } = await admin.storage.from('receipts').upload(file, photo, { contentType: 'image/jpeg' });
  if (upError) throw upError;

  // Due now.
  const { error: dueError } = await admin
    .from('salon_deletions')
    .update({ delete_after: new Date(Date.now() - 60_000).toISOString() })
    .eq('business_id', salon.businessId)
    .is('ended_at', null);
  if (dueError) throw dueError;
  const { error: runError } = await admin.functions.invoke('plan-alert', { body: {} });
  if (runError) throw runError;
  await expect
    .poll(async () => (await admin.from('businesses').select('id').eq('id', salon.businessId)).data?.length, { timeout: 30_000 })
    .toBe(0);
  const { data: left } = await admin.storage.from('receipts').list(`${salon.businessId}/expenses`);
  expect(left ?? []).toHaveLength(0);
  const { data: gone } = await admin.from('salon_deletions').select('business_id, reason, outcome').eq('code', salon.code).single();
  expect(gone).toEqual({ business_id: null, reason: null, outcome: 'deleted' });

  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=audit');
  await expect(page.locator('[data-testid="audit-salon:data_deleted"]').filter({ hasText: salon.code })).toContainText(
    `${salon.code}: all data deleted on`,
  );
});
