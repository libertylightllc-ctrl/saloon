/**
 * Release 7 A-2's screens on a phone of 390 and of 320 px, in English, Arabic, Urdu, Spanish and Portuguese: nothing is
 * wider than the phone. With E2E_SHOTS=1 it also keeps a picture of each for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { expectFits, ok } from './support/petSalon';
import { openPage, salon7, visitorDetails } from './support/salon7';
import { id, ownerOn, queueView, tab } from './support/ui';

const LANGS = ['en', 'ar', 'ur', 'es', 'pt'] as const;
const WIDTHS = [390, 320] as const;
const height = 844;

test.use({ viewport: { width: 390, height } });

async function speak(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
}

for (const lang of LANGS) {
  test(`group bookings, repeats and free time fit a phone: ${lang}`, async ({ page, mode, device }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode, { groups_on: true });
    const customer = ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Rana Booker', phone: '+971507654321' }).select('id').single())!.id as string;
    ok(
      await admin.from('appointments').insert({
        business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Busy', employee_id: s.saraId, status: 'booked', source: 'phone',
        scheduled_at: `${dubaiDate(29)}T12:00:00+04:00`, duration_min: 60, business_date: dubaiDate(29),
      }).select('id'),
    );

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
        await on.screenshot({ path: `e2e-results/shots/7b-${name}-${mode}-${lang}-${width}.png` });
      }
      await on.setViewportSize({ width: 390, height });
    };

    // The customer: a group on the page, and its link.
    const visitor = await device();
    await openPage(visitor, s);
    await speak(visitor, lang);
    await openPage(visitor, s);
    await id(visitor, 'booking-who-group').click();
    await seen(visitor, 'page-group', 'booking-who-group', 'start');
    await id(visitor, 'guest-name-1').fill('Lina');
    await id(visitor, 'guest-name-2').fill('Maya');
    for (const n of [1, 2]) await id(visitor, `guest-${n}`).getByTestId(`booking-service-${s.service}`).click();
    await seen(visitor, 'page-guest', 'guest-2', 'start');
    await id(visitor, 'group-how-together').click();
    await id(visitor, `booking-day-${dubaiDate(2)}`).click();
    await id(visitor, 'booking-time-12:00').click();
    await seen(visitor, 'page-group-time', 'group-how-together', 'start');
    await visitorDetails(visitor, 'Lina Visitor');
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'my-guest-Maya')).toBeVisible();
    await seen(visitor, 'link-guests');
    await id(visitor, 'my-guest-move-Maya').click();
    await seen(visitor, 'link-move-one', 'change-time', 'start');

    // The team: a group, a repeat, the group in the queue and at the till.
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await speak(page, lang);
    await page.goto('/settings/booking-rules');
    await expect(id(page, 'rule-groups')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'rules-groups', 'rule-groups');
    await page.goto(`/appointment/group?customer=${customer}&customerName=Rana%20Booker`);
    await expect(id(page, `guest-1-service-${s.service}`)).toBeVisible({ timeout: 30_000 });
    await seen(page, 'group-top');
    await id(page, 'guest-name-2').fill('Noor');
    for (const n of [1, 2]) await id(page, `guest-${n}-service-${s.service}`).click();
    await id(page, 'guest-1-staff-Sara').click();
    await id(page, 'guest-2-staff-Adam').click();
    await seen(page, 'group-guest', 'guest-2', 'start');
    await id(page, `date-${dubaiDate(1)}`).click();
    await id(page, 'slot-12:00').click();
    await seen(page, 'group-time', 'group-total');
    await id(page, 'group-submit').click();
    await expect(id(page, 'booking-saved')).toBeVisible();
    await seen(page, 'group-saved');

    await page.goto(`/appointment/new?kind=booking&customer=${customer}&customerName=Rana%20Booker`);
    await id(page, `pick-service-${s.service}`).click();
    await expect(id(page, 'appt-group')).toBeVisible();
    await seen(page, 'new-booking');
    await id(page, 'staff-Sara').click();
    await id(page, `date-${dubaiDate(1)}`).click();
    await id(page, 'slot-14:00').click();
    await id(page, 'repeat-on').click();
    await expect(id(page, 'repeat-date-6')).toBeVisible();
    await seen(page, 'repeat', 'repeat', 'start');
    // The time of the busy day: the row asks for an answer.
    ok(await admin.from('appointments').update({ scheduled_at: `${dubaiDate(29)}T14:00:00+04:00` }).eq('branch_id', s.owner.branchId).eq('customer_name', 'Busy').select('id'));
    await id(page, 'repeat-visits-minus').click();
    await expect(id(page, 'repeat-use-2')).toBeVisible();
    await seen(page, 'repeat-busy', 'repeat-date-2');
    await id(page, 'repeat-use-2').click();
    await id(page, 'repeat-skip-3').click();
    await seen(page, 'repeat-ready', 'repeat-result');
    await id(page, 'appointment-submit').click();
    await expect(id(page, 'booking-saved')).toBeVisible();

    const visits = ok(await admin.from('appointments').select('id, customer_name, group_id, series_id').eq('branch_id', s.owner.branchId).order('scheduled_at'))!;
    const noor = visits.find((v) => v.customer_name === 'Noor')!;
    const again = visits.find((v) => v.series_id !== null)!;
    await page.goto('/');
    await tab(page, 'queue');
    await queueView(page, 'list');
    await id(page, 'queue-day-tomorrow').click();
    await expect(id(page, `queue-row-${noor.id}`)).toBeVisible({ timeout: 30_000 });
    await seen(page, 'queue');
    await id(page, `queue-more-${noor.id}`).click();
    await expect(id(page, 'visit-guests')).toBeVisible();
    await seen(page, 'guest-menu');
    await id(page, 'action-cancel').click();
    await seen(page, 'guest-cancel', 'confirm-cancel-all');
    await page.goto('/');
    await tab(page, 'queue');
    await id(page, 'queue-day-tomorrow').click();
    await id(page, `queue-more-${again.id}`).click();
    await id(page, 'action-cancel').click();
    await seen(page, 'repeat-cancel', 'confirm-cancel-rest');

    ok(await admin.from('appointments').update({ status: 'waiting' }).eq('group_id', noor.group_id!).select('id'));
    await page.goto(`/sale?appointment=${noor.id}`);
    await expect(id(page, 'sale-one-bill')).toBeVisible({ timeout: 30_000 });
    await seen(page, 'sale-group');
    await id(page, 'checkout').click();
    await expect(id(page, 'checkout-due')).toBeVisible();
    await seen(page, 'checkout-group');

    // Free time in the service, and the gap in the calendar.
    await page.goto(`/services/form?id=${s.serviceId}`);
    await id(page, 'free-before').fill('20');
    await id(page, 'free-minutes').fill('30');
    await expect(id(page, 'free-rest')).toBeVisible();
    await seen(page, 'service-free-time', 'service-free-time');
    await id(page, 'service-save').click();
    await expect.poll(async () => (await admin.from('services').select('free_min').eq('id', s.serviceId).single()).data?.free_min).toBe(30);
    const gap = ok(
      await s.owner.client.rpc('create_appointment', {
        p: { branch_id: s.owner.branchId, kind: 'booking', guest_name: 'Mona', employee_id: s.adamId, service_ids: [s.serviceId], scheduled_at: `${dubaiDate(1)}T16:00:00+04:00` },
      }),
    ) as string;
    await page.goto('/');
    await tab(page, 'queue');
    await queueView(page, 'calendar');
    await id(page, 'calendar-next-day').click();
    // One person a page on a phone: to Adam's.
    for (let i = 0; i < 3 && (await id(page, 'calendar-person').innerText()) !== 'Adam'; i++) await id(page, 'calendar-next-person').click();
    await expect(id(page, 'calendar-person')).toHaveText('Adam');
    await expect(id(page, `cal-block-${gap}-after`)).toBeVisible();
    await seen(page, 'calendar-gap', `cal-block-${gap}`);
  });
}
