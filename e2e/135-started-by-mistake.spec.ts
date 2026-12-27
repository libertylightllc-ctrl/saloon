/**
 * A visit started by mistake (owner's plan, 27 Dec 2026): the owner puts it back or cancels it with a reason, a deposit is put
 * back first, the front desk and the stylist do not see the buttons, and the screens fit a phone of 390 and 320 px.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { id, ownerOn, staffOn, tab } from './support/ui';

const height = 844;
test.use({ viewport: { width: 390, height } });

async function started(s: Salon7, guest: string, more: object = { kind: 'walk_in' }) {
  const visit = ok(
    await s.owner.client.rpc('create_appointment', {
      p: { branch_id: s.owner.branchId, guest_name: guest, service_ids: [s.serviceId], employee_id: s.saraId, ...more },
    }),
  ) as string;
  ok(await s.owner.client.rpc('start_service', { p_id: visit }));
  return visit;
}
/** Noon tomorrow with Adam: free, and inside the opening hours whenever the test runs. */
const tomorrow = (s: Salon7) => ({ kind: 'booking', scheduled_at: `${dubaiDate(1)}T12:00:00+04:00`, employee_id: s.adamId });
const row = async (visit: string) =>
  ok(await admin.from('appointments').select('status, started_at, checked_in_at, cancel_reason, deposit_status').eq('id', visit).single())!;
const more = (page: Page, visit: string) => id(page, `queue-more-${visit}`).click();
/** Rows of money and stock: the same before and after. */
const money = async (s: Salon7) =>
  Promise.all(
    (['sales', 'journal_entries', 'stock_movements'] as const).map(
      async (t) => (await admin.from(t).select('id', { count: 'exact', head: true }).eq('business_id', s.owner.businessId)).count,
    ),
  );

test('the owner puts one visit back and cancels another with a reason', async ({ page, mode }) => {
  const s = await salon7(mode);
  const wrong = await started(s, 'Rana');
  const gone = await started(s, 'Omar');
  const before = await money(s);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await tab(page, 'queue');

  await more(page, wrong);
  await id(page, 'action-put-back').click();
  await expect.poll(async () => (await row(wrong)).status).toBe('waiting');
  expect((await row(wrong)).started_at).toBeNull();
  await expect(id(page, `queue-more-${wrong}`)).toBeVisible();

  await more(page, gone);
  await id(page, 'action-cancel-visit').click();
  await expect(id(page, 'cancel-sure')).toBeVisible();
  await expect(id(page, 'confirm-cancel')).toBeDisabled();
  await id(page, 'cancel-reason').fill('Wrong person');
  await id(page, 'confirm-cancel').click();
  await expect.poll(async () => (await row(gone)).status).toBe('cancelled');
  const after = await row(gone);
  expect([after.cancel_reason, after.started_at !== null]).toEqual(['Wrong person', true]);
  expect(await money(s)).toEqual(before);
});

test('a visit with a deposit is put back first', async ({ page, mode }) => {
  const s = await salon7(mode);
  const visit = await started(s, 'Lina', { ...tomorrow(s), deposit_minor: 2000, deposit_method: 'cash' });
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await more(page, visit);
  await expect(id(page, 'started-why')).toBeVisible();
  await expect(id(page, 'action-cancel-visit')).toHaveCount(0);
  await id(page, 'action-put-back').click();
  await expect.poll(async () => (await row(visit)).status).toBe('booked');
  const now = await row(visit);
  expect([now.deposit_status, now.checked_in_at]).toEqual(['held', null]);
  await more(page, visit);
  await expect(id(page, 'action-cancel')).toBeVisible();
});

test('the front desk and the stylist do not see the buttons', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  const visit = await started(s, 'Rana');
  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await tab(page, 'queue');
  await expect(page.getByText('Rana').filter({ visible: true }).first()).toBeVisible();
  await id(page, `queue-more-${visit}`).click();
  await page.waitForTimeout(500);
  await expect(id(page, 'action-put-back')).toHaveCount(0);
  await expect(id(page, 'action-cancel-visit')).toHaveCount(0);
  const phone = await device();
  await staffOn(phone, mode, s.owner.code, s.sara.username, s.sara.password);
  await tab(phone, 'queue');
  await expect(phone.getByText('Rana').filter({ visible: true }).first()).toBeVisible();
  const dots = id(phone, `queue-more-${visit}`);
  if (await dots.count()) await dots.click();
  await phone.waitForTimeout(500);
  await expect(id(phone, 'action-put-back')).toHaveCount(0);
  await expect(id(phone, 'action-cancel-visit')).toHaveCount(0);
});

for (const lang of ['en', 'ar', 'ur', 'es', 'pt'] as const) {
  test(`a visit started by mistake fits a phone: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(180_000);
    const s = await salon7(mode);
    const visit = await started(s, 'Rana');
    const paid = await started(s, 'Lina', { ...tomorrow(s), deposit_minor: 2000, deposit_method: 'cash' });
    const gone = await started(s, 'Omar');
    ok(await s.owner.client.rpc('cancel_started_visit', { p_id: gone, p_reason: 'Wrong person' }));
    const seen = async (name: string) => {
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(150);
        await expectFits(page, `${name} at ${width} (${lang})`);
        if (process.env.E2E_SHOTS !== '1') continue;
        await page.waitForTimeout(700);
        await page.screenshot({ path: `e2e-results/shots/sm-${name}-${mode}-${lang}-${width}.png` });
      }
      await page.setViewportSize({ width: 390, height });
    };
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.goto('/');
    await tab(page, 'queue');
    await id(page, 'queue-day-tomorrow').click();
    await more(page, paid);
    await expect(id(page, 'started-why')).toBeVisible();
    await seen('deposit');
    await page.goto('/');
    await tab(page, 'queue');
    await more(page, visit);
    await expect(id(page, 'action-cancel-visit')).toBeVisible();
    await seen('menu');
    await id(page, 'action-cancel-visit').click();
    await id(page, 'cancel-reason').fill('Wrong person');
    await seen('sure');
    await page.goto('/');
    await tab(page, 'queue');
    await expect(id(page, `queue-row-${gone}`).first()).toBeVisible();
    await id(page, `queue-row-${gone}`).first().scrollIntoViewIfNeeded();
    await seen('list');
    await page.goto('/accounts?tab=history');
    await expect(page.getByText('Omar').filter({ visible: true }).first()).toBeVisible();
    await seen('history');
  });
}
