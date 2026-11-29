/**
 * Data requests on a salon's page in the console (still-open brief of 29 Nov 2026, Part 3.2): with a reason, export
 * all of a salon's data (the same ZIP as its own Backup & recovery), find a customer by name, export their data, and
 * delete their personal data with DELETE typed. Their sale stays, under "Deleted customer"; Changes says what was done,
 * naming the record, never the person. Made-up names.
 */
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';

import { strFromU8, unzipSync } from 'fflate';

import { admin, createOwner, makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn } from './support/ui';

test('a platform owner exports a salon, then exports and deletes one customer’s data', async ({ page, mode }) => {
  const n = randomUUID().slice(0, 6);
  const platform = await createOwner(mode);
  await makePlatformAdmin(platform.email);
  const salon = await createOwner(mode);
  const name = `Rania ${n}`;
  const { data: customer, error } = await admin
    .from('customers')
    .insert({ business_id: salon.businessId, name, phone: '+971 50 123 4567', notes: 'Allergic to ammonia' })
    .select('id')
    .single();
  if (error) throw error;

  await ownerOn(page, mode, platform.email, platform.password);
  await page.goto('/console?tab=salons');
  await id(page, 'console-salon-search').fill(salon.code);
  await id(page, `admin-salon-${salon.code}`).click();

  // A reason first; then the whole salon, as its own backup has it.
  await expect(id(page, 'console-data-export')).toBeDisabled();
  await id(page, 'console-data-reason').fill('The owner asked by email');
  const [all] = await Promise.all([page.waitForEvent('download'), id(page, 'console-data-export').click()]);
  expect(all.suggestedFilename()).toMatch(/-export-\d{4}-\d{2}-\d{2}\.zip$/);
  const zip = unzipSync(readFileSync((await all.path())!));
  for (const file of ['businesses.csv', 'customers.csv', 'sales.csv', 'employees.csv', 'audit_log.csv', 'journal_lines.csv', 'inventory.csv']) {
    expect(Object.keys(zip)).toContain(file);
  }
  expect(strFromU8(zip['customers.csv']!)).toContain(name);

  // One customer: found by name, exported, then deleted.
  await id(page, 'console-data-search').fill(name);
  await expect(id(page, `console-person-customer-${name}`)).toContainText('Customer');
  const [one] = await Promise.all([page.waitForEvent('download'), id(page, `console-person-export-${name}`).click()]);
  expect(one.suggestedFilename()).toContain(`-customer-${customer.id.slice(0, 8)}-`);
  expect(strFromU8(unzipSync(readFileSync((await one.path())!))['customer.csv']!)).toContain('Allergic to ammonia');

  await id(page, `console-person-erase-${name}`).click();
  await expect(id(page, 'console-person-erase-confirm')).toContainText('Their sales and bookings stay');
  await id(page, 'console-person-erase-type').fill('delete');
  await expect(id(page, 'console-person-erase-yes')).toBeDisabled();
  await id(page, 'console-person-erase-type').fill('DELETE');
  await id(page, 'console-person-erase-yes').click();
  await expect(id(page, 'console-person-erased')).toHaveText(`Done: ${name} is now “Deleted customer”.`);
  const { data: after } = await admin.from('customers').select('name, phone, notes, erased_at').eq('id', customer.id).single();
  expect(after).toMatchObject({ name: 'Deleted customer', phone: null, notes: null });
  expect(after!.erased_at).not.toBeNull();

  // Changes: what was done and which record, never who.
  await page.goto('/console?tab=audit');
  await expect(id(page, 'audit-data:export').first()).toContainText('all data exported · The owner asked by email');
  await expect(id(page, 'audit-data:person_erase').first()).toContainText(`personal data of one customer deleted (customer ${customer.id.slice(0, 8)})`);
  await expect(page.getByText(name)).toHaveCount(0);
});
