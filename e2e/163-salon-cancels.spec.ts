/**
 * Who cancels (migration 254): the salon cancels, the advance payment always goes back in full; the customer cancels late, it
 * stays with the salon. And "Nothing To Avoid" for the old alert. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate } from './support/api';
import { inDatabase, oldAllergy } from './support/database';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { field, id, ownerOn, queueView, text } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const LANGS = ['en', 'ar', 'hi', 'ur', 'fr', 'es', 'pt'] as const;
const height = 844;
test.use({ viewport: { width: 390, height } });

const speak = (page: Page, lang: string) => page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
async function seen(page: Page, name: string, focus?: string) {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height });
    if (focus) await id(page, focus).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    await expectFits(page, `${name} at ${width}`);
    if (shots && width === 390) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `e2e-results/shots/sc-${name}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height });
}
/** A booking paid in advance, moved to an hour from now: too late for the customer to cancel without losing the money. */
async function late(s: Salon7, name: string, hour: string) {
  const visit = ok(
    await s.owner.client.rpc('create_appointment', {
      p_payload: {
        branch_id: s.owner.branchId, kind: 'booking', customer_name: name, service_ids: [s.serviceId], employee_id: s.adamId,
        scheduled_at: `${dubaiDate(1)}T${hour}:00+04:00`, deposit_minor: 2000, deposit_method: 'cash',
      },
    }),
  ) as string;
  return visit;
}
const row = async (visit: string) => ok(await admin.from('appointments').select('status, deposit_status, cancelled_by').eq('id', visit).single());
async function cancelSheet(page: Page, visit: string) {
  await page.goto('/queue');
  await queueView(page, 'list');
  await id(page, 'queue-day-tomorrow').click();
  await id(page, `queue-more-${visit}`).click();
  await id(page, 'action-cancel').click();
  await expect(id(page, 'who-cancels')).toBeVisible();
}

test('late: the salon cancels and the money goes back, the customer cancels and the salon keeps it', async ({ page, mode }) => {
  const s = await salon7(mode);
  const ours = await late(s, 'Lina Demo', '12:00');
  const theirs = await late(s, 'Omar Demo', '14:00');
  // Tomorrow is less than the salon's 48 hours away, whatever the time is now.
  const branch = ok(await admin.from('branches').select('settings').eq('id', s.owner.branchId).single())!;
  await admin.from('branches').update({ settings: { ...(branch.settings as object), cancel_cutoff_hours: 48 } }).eq('id', s.owner.branchId).throwOnError();
  await ownerOn(page, mode, s.owner.email, s.owner.password);

  await cancelSheet(page, ours);
  await id(page, 'cancel-reason').fill('Chair is broken');
  await expect(id(page, 'confirm-cancel')).toBeDisabled();
  await id(page, 'who-cancels-customer').click();
  await expect(id(page, 'who-cancels-money')).toContainText('stays with the salon');
  await seen(page, `customer-late-${mode}`);
  await id(page, 'who-cancels-salon').click();
  await expect(id(page, 'who-cancels-money')).toContainText('gets the full');
  await seen(page, `salon-${mode}`);
  await id(page, 'confirm-cancel').click();
  await expect(text(page, 'Cancelled Lina Demo. The advance payment goes back.')).toBeVisible();
  expect(await row(ours)).toEqual({ status: 'cancelled', deposit_status: 'refunded', cancelled_by: 'salon' });

  await cancelSheet(page, theirs);
  await id(page, 'who-cancels-customer').click();
  await id(page, 'cancel-reason').fill('Is travelling');
  await id(page, 'confirm-cancel').click();
  await expect(text(page, 'Cancelled Omar Demo. The advance payment is kept.')).toBeVisible();
  expect(await row(theirs)).toEqual({ status: 'cancelled', deposit_status: 'forfeited', cancelled_by: 'customer' });
});

test('Nothing To Avoid switches the old alert off; an old note still asks for a product first', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const people = ok(
    await admin.from('customers').insert(['Huda Demo', 'Rania Demo', 'Mona Demo'].map((name) => ({ business_id: owner.businessId, name }))).select('id, name'),
  )!;
  const who = (name: string) => people.find((c) => c.name === name)!.id as string;
  oldAllergy(who('Huda Demo'), null);
  oldAllergy(who('Rania Demo'), 'Nuts');
  oldAllergy(who('Mona Demo'), null);
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto(`/customers/${who('Rania Demo')}`);
  await expect(id(page, 'old-allergy-write')).toBeVisible();
  await expect(id(page, 'old-alert-nothing')).toHaveCount(0);

  await page.goto(`/customers/${who('Huda Demo')}`);
  await expect(id(page, 'old-alert-write')).toBeVisible();
  await seen(page, `nothing-${mode}`, 'old-alert');
  await id(page, 'old-alert-nothing').click();
  await expect(text(page, 'Alert switched off')).toBeVisible();
  await expect(id(page, 'old-alert')).toHaveCount(0);
  await seen(page, `nothing-done-${mode}`);
  const { risk_flags } = ok(await admin.from('customers').select('risk_flags').eq('id', who('Huda Demo')).single())!;
  expect(risk_flags).toEqual([]);

  // At a salon in Qatar there is no box for products: only the switch.
  inDatabase(`update public.businesses set country_code = 'QA' where id = '${owner.businessId}'`);
  await page.goto(`/customers/${who('Mona Demo')}`);
  await expect(id(page, 'old-alert-nothing')).toBeVisible();
  await expect(id(page, 'old-alert-write')).toHaveCount(0);
});

for (const lang of LANGS) {
  test(`who cancels and Nothing To Avoid fit a phone: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(180_000);
    const s = await salon7(mode);
    const visit = await late(s, 'Lina Demo', '12:00');
    const huda = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Huda Demo' }).select('id').single())!.id as string;
    oldAllergy(huda, null);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await cancelSheet(page, visit);
    await id(page, 'who-cancels-salon').click();
    await seen(page, `who-${mode}-${lang}`);
    await page.goto(`/customers/${huda}`);
    await expect(id(page, 'old-alert-nothing')).toBeVisible();
    await seen(page, `nothing-${mode}-${lang}`, 'old-alert');
    await page.goto('/settings/branch');
    await expect(field(page, 'cancel_cutoff_hours')).toHaveValue('24');
    await seen(page, `rules-${mode}-${lang}`, 'field-cancel_cutoff_hours');
  });
}
