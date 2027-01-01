/**
 * Who cancels (migration 254): the salon cancels, the advance payment always goes back in full; the customer cancels late, it
 * stays with the salon. And "Nothing To Avoid" for the old alert. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, staffEmail, userClient } from './support/api';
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
  const who = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name }).select('id').single())!;
  const visit = ok(
    await s.owner.client.rpc('create_appointment', {
      p: {
        branch_id: s.owner.branchId, kind: 'booking', customer_id: who.id, service_ids: [s.serviceId], employee_id: s.adamId,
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

test('the front desk cancels for the salon too late for a free cancellation: the owner reads who, which customer and how much', async ({ page, mode }) => {
  const s = await salon7(mode);
  const desk = await createStaff(s.owner, 'cashier', { name: 'Dina Desk' });
  const visit = await late(s, 'Lina Demo', '12:00');
  const branch = ok(await admin.from('branches').select('settings').eq('id', s.owner.branchId).single())!;
  await admin.from('branches').update({ settings: { ...(branch.settings as object), cancel_cutoff_hours: 48 } }).eq('id', s.owner.branchId).throwOnError();
  const dina = await userClient(staffEmail(s.owner.code, desk.username), desk.password);
  ok(await dina.rpc('cancel_appointment', { p_id: visit, p_reason: 'Chair is broken', p_by: 'salon' }));
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  const row = id(page, 'notification-advance_returned');
  for (const lang of shots ? LANGS : (['en'] as const)) {
    await speak(page, lang);
    await page.goto('/notifications');
    await id(page, 'notifications-tab-other').click();
    await expect(row).toContainText('Lina Demo');
    await expect(row).toContainText('Dina Desk');
    await seen(page, `bell-${mode}-${lang}`);
  }
  await speak(page, 'en');
  await page.goto('/notifications');
  await id(page, 'notifications-tab-other').click();
  await expect(row).toContainText('Advance payment given back: AED 20.00');
  await expect(row).toContainText('cancelled for the salon by Dina Desk');
  await page.goto('/accounts?tab=history');
  await expect(text(page, 'The salon cancelled Lina Demo and gave back AED 20.00 it could have kept: Chair is broken')).toBeVisible();
  await seen(page, `history-${mode}`);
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

/** The month before today in Dubai, as the payroll writes it. */
const lastMonth = () => {
  const [y, m] = dubaiDate(0).split('-').map(Number);
  return m === 1 ? `${y! - 1}-12` : `${y}-${String(m! - 1).padStart(2, '0')}`;
};
const oldNumber = (o: { businessId: string; branchId: string }) =>
  admin.from('compliance_documents').insert({ business_id: o.businessId, branch_id: o.branchId, doc_type: 'trade_licence', holder_type: 'company', number: 'CN-77', expires_on: dubaiDate(65) }).throwOnError();

test('only an old number: write it down; WPS shows last month and no percent when nobody was paid', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await createStaff(owner, 'staff', { name: 'Adam' });
  await oldNumber(owner);
  // An old approved payroll is not "now".
  ok(await owner.client.rpc('generate_payroll', { p_business: owner.businessId, p_period: dubaiDate(0).slice(0, 7) }));
  await admin.from('payroll_runs').update({ status: 'approved', period: '2026-09' }).eq('business_id', owner.businessId).throwOnError();
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/compliance');
  await expect(id(page, 'old-papers')).toContainText('Please write them down by');
  await expect(id(page, 'old-papers')).not.toContainText('download');
  await seen(page, `numbers-${mode}`);
  await id(page, 'compliance-tab-wps').click();
  await expect(id(page, 'wps-none')).toHaveText('No salaries yet');
  await expect(id(page, 'wps-pct')).toHaveCount(0);
  const [y, m] = lastMonth().split('-').map(Number);
  await expect(id(page, 'wps-card')).toContainText(`${new Date(Date.UTC(y!, m! - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' })} ${y}`);
  await seen(page, `wps-${mode}`);

  // Last month's payroll, with nobody on WPS, then with one salary ticked.
  await admin.from('payroll_runs').update({ period: lastMonth() }).eq('business_id', owner.businessId).throwOnError();
  const run = ok(await admin.from('payroll_runs').select('id').eq('business_id', owner.businessId).single())!;
  const adam = ok(await admin.from('employees').select('id').eq('business_id', owner.businessId).eq('full_name', 'Adam').single())!;
  await admin.from('payroll_lines').delete().eq('run_id', run.id).throwOnError();
  await admin
    .from('payroll_lines')
    .insert({ run_id: run.id, business_id: owner.businessId, branch_id: owner.branchId, employee_id: adam.id, base_minor: 300_000, net_minor: 300_000, wps_status: 'na' })
    .throwOnError();
  await page.goto('/compliance');
  await id(page, 'compliance-tab-wps').click();
  await expect(id(page, 'wps-none')).toHaveText('No salaries through WPS in this month');
  await admin.from('payroll_lines').update({ wps_status: 'proven' }).eq('business_id', owner.businessId).throwOnError();
  await page.goto('/compliance');
  await id(page, 'compliance-tab-wps').click();
  await expect(id(page, 'wps-pct')).toContainText('100%');
  await seen(page, `wps-sent-${mode}`);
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
    await oldNumber(s.owner);
    await page.goto('/compliance');
    await expect(id(page, 'old-papers')).toBeVisible({ timeout: 30_000 });
    await seen(page, `numbers-${mode}-${lang}`);
    await id(page, 'compliance-tab-wps').click();
    await expect(id(page, 'wps-none')).toBeVisible();
    await seen(page, `wps-${mode}-${lang}`);
  });
}
