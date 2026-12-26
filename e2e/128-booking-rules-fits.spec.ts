/**
 * Release 7 A-1's screens on a phone of 390 and of 320 px, in English, Arabic, Urdu, Spanish and Portuguese: nothing is
 * wider than the phone. With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { addOns, fillDay, openPage, salon7, visitorDetails } from './support/salon7';
import { id, ownerOn, tab } from './support/ui';

const LANGS = ['en', 'ar', 'ur', 'es', 'pt'] as const;
const WIDTHS = [390, 320] as const;
const height = 844;

test.use({ viewport: { width: 390, height } });

async function speak(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
}

for (const lang of LANGS) {
  test(`booking rules, requests, add-ons, prices by person and the waitlist fit a phone: ${lang}`, async ({ page, mode, device }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode, { approve_first: true, waitlist_on: true });
    await addOns(s);
    ok(await s.owner.client.rpc('save_staff_prices', { p_service: s.serviceId, p_rows: [{ employee_id: s.saraId, price_minor: 12_000, duration_min: 75 }] }));
    const full = dubaiDate(3);
    const evening = await fillDay(s, full);

    /** Both widths, each with its picture. */
    const seen = async (on: Page, name: string, focus?: string, block: 'center' | 'start' = 'center') => {
      for (const width of WIDTHS) {
        await on.setViewportSize({ width, height });
        if (focus) await id(on, focus).first().evaluate((el, at) => el.scrollIntoView({ block: at }), block);
        await on.waitForTimeout(150);
        await expectFits(on, `${name} at ${width} (${lang})`);
        if (process.env.E2E_SHOTS !== '1') continue;
        await on.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await on.waitForTimeout(700);
        await on.screenshot({ path: `e2e-results/shots/7a-${name}-${mode}-${lang}-${width}.png` });
      }
      await on.setViewportSize({ width: 390, height });
    };

    // The customer: a request on a free day, then the waitlist of a full one.
    const visitor = await device();
    await openPage(visitor, s);
    await speak(visitor, lang);
    await openPage(visitor, s);
    await id(visitor, `booking-service-${s.service}`).click();
    await expect(id(visitor, 'booking-add-on-first')).toBeVisible();
    await id(visitor, 'booking-add-on-Long').click();
    await seen(visitor, 'page-add-ons', 'booking-add-on-Long', 'start');
    await id(visitor, `booking-day-${dubaiDate(1)}`).click();
    await id(visitor, 'booking-time-12:00').click();
    await visitorDetails(visitor, 'Omar Visitor');
    await seen(visitor, 'page-request', 'field-phone');
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'my-booking-waiting')).toBeVisible();
    await seen(visitor, 'page-waiting');
    await openPage(visitor, s);
    await id(visitor, `booking-service-${s.service}`).click();
    await id(visitor, 'booking-add-on-Short').click();
    await id(visitor, `booking-day-${full}`).click();
    await expect(id(visitor, 'booking-full-day')).toBeVisible();
    await id(visitor, 'booking-part-evening').click();
    await seen(visitor, 'page-full-day', 'booking-full-day');
    await visitorDetails(visitor, 'Lina Visitor', '+971 50 765 4322');
    await id(visitor, 'booking-join-waitlist').click();
    await expect(id(visitor, 'booking-on-waitlist')).toBeVisible();
    await seen(visitor, 'page-on-waitlist', 'booking-on-waitlist');

    // The salon.
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/settings/booking-rules');
    await expect(id(page, 'rule-answer')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'rules');
    await seen(page, 'rules-approve', 'rule-answer');
    await page.goto(`/services/form?id=${s.serviceId}`);
    await expect(id(page, 'add-on-name-1-2')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'service-add-ons', 'add-on-group-1', 'start');
    await seen(page, 'service-people', 'service-staff-prices');
    await page.goto('/');
    await tab(page, 'queue');
    await expect(id(page, 'request-Omar Visitor')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'queue-requests');
    await id(page, 'request-decline').click();
    await expect(id(page, 'request-reason')).toBeVisible();
    await seen(page, 'request-decline');
    await id(page, 'request-decline-confirm').click();
    await expect(id(page, 'request-done')).toBeVisible();
    await seen(page, 'request-declined');

    ok(await s.owner.client.rpc('cancel_appointment', { p_id: evening, p_reason: 'Customer called' }));
    await page.goto('/waitlist');
    await expect(id(page, 'waiting-offer-Lina Visitor')).toBeEnabled({ timeout: 30_000 });
    await seen(page, 'waitlist');
    await id(page, 'waiting-offer-Lina Visitor').click();
    await id(page, 'booking-time-18:00').click();
    await seen(page, 'waitlist-offer');
    await page.goto('/waitlist/add');
    await id(page, `waitlist-service-${s.service}`).click();
    await expect(id(page, 'add-on-Long')).toBeVisible();
    await seen(page, 'waitlist-add', `waitlist-service-${s.service}`);

    // Checkout with the add-on, and the receipt's page.
    const visitId = ok(
      await s.owner.client.rpc('create_appointment', {
        p: {
          branch_id: s.owner.branchId, kind: 'walk_in', guest_name: 'Mona', employee_id: s.saraId, service_ids: [s.serviceId],
          option_ids: ok(await admin.from('service_options').select('id').eq('business_id', s.owner.businessId).eq('name', 'Long'))!.map((o) => o.id),
        },
      }),
    ) as string;
    await page.goto(`/sale?appointment=${visitId}`);
    await id(page, 'checkout').click();
    await expect(id(page, 'line-add-on-Long')).toBeVisible();
    await id(page, `add-ons-${s.service}`).click();
    await seen(page, 'checkout-add-ons', 'line-add-on-Long');
  });
}
