/**
 * Home Service (Release 4): the owner sets it up on the map; the front desk books a home visit; the stylist does the day
 * and takes the payment; the cash waits under the stylist's name until it is handed in; and a customer books at home online.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, journalTotals } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { bookHome, DAY, homeSalon, MAP_BROWSER, mapReady, north, stubMap } from './support/home';
import { expectMoney, id, idStarts, ownerOn, printedText, staffOn, tab, text } from './support/ui';

test.use({ launchOptions: MAP_BROWSER });

/** Taps the map this many pixels from its middle. */
async function tapMap(page: Page, testId: string, dx: number, dy: number) {
  await mapReady(page, testId);
  const map = id(page, testId);
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  await map.click({ position: { x: box.width / 2 + dx, y: box.height / 2 + dy } });
}

test('the owner turns Home Service on: the pin, an area with a fee per km, and a service at home', async ({
  page,
  mode,
}) => {
  const s = await homeSalon(mode, { setUp: false });
  await stubMap(page);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/settings/home-service');
  await id(page, 'home-on').click();
  await expect(id(page, 'home-missing')).toContainText('pin');
  await expect(id(page, 'area-add')).toHaveAttribute('aria-disabled', 'true');
  await tapMap(page, 'home-pin', 20, 10);
  await expect(id(page, 'home-pin-set')).toBeVisible();
  await id(page, 'home-staff-pay').click();
  await id(page, 'home-save').click();
  await expect(text(page, 'Home Service saved')).toBeVisible();

  // A circle of 10 km, AED 3 for each km, at least AED 50.
  await id(page, 'area-add').click();
  await id(page, 'area-name').fill('Near Us');
  await id(page, 'area-radius').fill('10');
  await id(page, 'area-fee-kind-per_km').click();
  await id(page, 'area-fee').fill('3');
  await id(page, 'area-min-order').fill('50');
  await id(page, 'area-save').click();
  await expect(id(page, 'area-Near Us')).toBeVisible();
  // One drawn by hand: three corners.
  await id(page, 'area-add').click();
  await id(page, 'area-name').fill('Drawn');
  await id(page, 'area-shape-drawn').click();
  await expect(id(page, 'area-save')).toHaveAttribute('aria-disabled', 'true');
  for (const [dx, dy] of [
    [-60, -40],
    [60, -40],
    [0, 60],
  ] as const)
    await tapMap(page, 'area-map', dx, dy);
  await id(page, 'area-fee').fill('20');
  await id(page, 'area-save').click();
  await expect(id(page, 'area-Drawn')).toBeVisible();
  const { data: areas } = await admin
    .from('service_areas')
    .select('name, shape, radius_m, points, fee_kind, fee_minor, min_order_minor')
    .eq('branch_id', s.owner.branchId)
    .order('created_at');
  expect(areas![0]).toMatchObject({
    shape: 'radius',
    radius_m: 10_000,
    fee_kind: 'per_km',
    fee_minor: 300,
    min_order_minor: 5_000,
  });
  expect(areas![1]!.points).toHaveLength(3);

  // The service: at the salon and at home, with its own price at home.
  await expect(id(page, 'home-missing')).toBeVisible();
  await page.goto(`/services/form?id=${s.serviceId}`);
  await id(page, 'service-place-both').click();
  await id(page, 'service-home-price').fill('100');
  await id(page, 'service-save').click();
  await expect
    .poll(
      async () =>
        (
          await admin
            .from('services')
            .select('place, home_price_minor')
            .eq('id', s.serviceId)
            .single()
        ).data,
    )
    .toEqual({ place: 'both', home_price_minor: 10_000 });
  await page.goto('/settings/home-service');
  await expect(id(page, 'home-services')).toContainText('1');
  await expect(id(page, 'home-missing')).toHaveCount(0);
});

test('booked at home by the front desk, done and paid by the stylist, the cash handed in: AED 123.90', async ({
  page,
  mode,
  device,
}) => {
  const s = await homeSalon(mode);
  await stubMap(page);
  await ownerOn(page, mode, s.owner.email, s.owner.password);

  // The front desk books: the saved address gives 6 km × AED 3.
  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, 'appt-place-home').click();
  await id(page, 'customer-search').fill('Rania');
  await id(page, 'customer-result-Rania Karim').click();
  await id(page, `pick-service-${s.service}`).click();
  await expect(id(page, `home-saved-${s.addressId}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(id(page, 'home-quote')).toContainText('AED 18.00');
  await expect(id(page, 'home-quote')).toContainText('6.0 km');
  await id(page, 'staff-Aisha').click();
  await id(page, `date-${DAY}`).click();
  await id(page, 'slot-12:00').click();
  await id(page, 'appointment-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();
  const { data: visit } = await admin
    .from('home_visits')
    .select('appointment_id, fee_minor, distance_m')
    .eq('branch_id', s.owner.branchId)
    .single();
  expect(visit).toMatchObject({ fee_minor: 1_800, distance_m: 6_000 });

  // The stylist's own day: the address with its note, Directions, and one step after the other.
  const phone = await device();
  await staffOn(phone, mode, s.owner.code, s.stylist.username, s.stylist.password);
  await phone.goto('/home-visits');
  await id(phone, `date-${DAY}`).click();
  const card = id(phone, 'home-visit-Rania Karim');
  await expect(card).toContainText('Villa 12');
  await expect(card).toContainText('Blue gate, ring twice');
  await expect(id(phone, 'directions-google')).toBeVisible();
  await expect(id(phone, 'directions-apple')).toBeVisible();
  await id(phone, 'home-visit-on_my_way').click();
  await expect(id(phone, 'on-my-way')).toBeVisible();
  await id(phone, 'on-my-way-done').click();
  await id(phone, 'home-visit-arrived').click();
  await id(phone, 'home-visit-done').click();

  // The payment: the travel fee is on it already, with VAT on both.
  await id(phone, 'home-visit-pay').click();
  await id(phone, 'checkout').click();
  await expect(id(phone, 'travel-fee-line')).toContainText('18.00');
  await expect(id(phone, 'home-cash')).toContainText('Aisha');
  await expectMoney(phone, 'checkout-due', 12_390);
  await id(phone, 'save-sale').click();
  await expect(id(phone, 'sale-done')).toBeVisible();
  await expectMoney(phone, 'sale-done-total', 12_390);
  await id(phone, 'new-sale').click();
  await expect(id(phone, 'my-home-cash')).toContainText('123.90');

  // Daily closing: the drawer is as it was; the cash is with Aisha until Cash Handed In.
  await page.goto('/cash-closing');
  await expect(id(page, 'with-Aisha')).toContainText('With Aisha: AED 123.90');
  await expectMoney(page, 'closing-expected', 10_000);
  await id(page, 'hand-in-Aisha').click();
  await expect(id(page, 'hand-in-visit-12390')).toBeVisible();
  await id(page, 'hand-in-confirm').click();
  await expect(id(page, 'with-stylists')).toHaveCount(0);
  await expectMoney(page, 'closing-expected', 22_390);
  const books = await journalTotals(s.owner.businessId);
  expect(books.debit).toBe(books.credit);

  // The report, and the receipt with the travel fee on its own line.
  await page.goto('/reports?type=home_visits');
  await expect(text(page, 'Aisha').first()).toBeVisible();
  const { data: sale } = await admin
    .from('sales')
    .select('id')
    .eq('branch_id', s.owner.branchId)
    .single();
  await page.goto(`/sales/${sale!.id}`);
  await id(page, 'sale-print').click();
  await expect.poll(() => printedText(page), { timeout: 20_000 }).toContain('Travel');
  expect(await printedText(page)).toContain('123.90');
});

test('a customer books at home online: the fee first, then the time; outside the area, a WhatsApp request', async ({
  page,
  mode,
}) => {
  const s = await homeSalon(mode);
  await stubMap(page);
  const pick = async () => {
    await page.goto(`/b/${s.slug}`);
    await id(page, 'booking-place-home').click();
    await id(page, `booking-service-${s.service}`).click();
    await id(page, `booking-day-${DAY}`).click();
    await expect(id(page, 'booking-home-first')).toBeVisible();
    await id(page, 'booking-address-building').fill('Villa 12');
    await id(page, 'booking-address-area').fill('Al Safa 2');
    await id(page, 'booking-address-city').fill('Dubai');
  };
  // Over 10 km away: told so, with a ready request.
  await pick();
  await tapMap(page, 'booking-pin', 160, 0);
  await expect(id(page, 'booking-home-ask')).toBeVisible();
  await expect(id(page, 'booking-home-whatsapp')).toBeVisible();
  await expect(id(page, 'booking-submit')).toHaveAttribute('aria-disabled', 'true');

  // Near: the fee is the distance shown × AED 3.
  await pick();
  await tapMap(page, 'booking-pin', 0, -87);
  const fee = id(page, 'booking-travel-fee');
  await expect(fee).toContainText('in a straight line');
  const shown = (await fee.innerText()).replace(/\u00a0/g, ' ');
  const km = Number(/([\d.]+) km/.exec(shown)![1]);
  expect(shown).toContain(`AED ${(km * 3).toFixed(2)}`);
  await id(page, 'booking-time-12:00').click();
  await id(page, 'field-name').fill('Omar Visitor');
  await id(page, 'field-phone').fill('+971 50 765 9999');
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-booking-home')).toContainText('Villa 12');
  const { data: visit } = await admin
    .from('home_visits')
    .select('fee_minor')
    .eq('branch_id', s.owner.branchId)
    .single();
  expect(visit!.fee_minor).toBe(Math.round(km * 300));
});

test('when the map does not open, the customer types the address and asks on WhatsApp; the front desk can still book', async ({
  page,
  mode,
  device,
}) => {
  const s = await homeSalon(mode);
  await stubMap(page, true);
  await page.goto(`/b/${s.slug}`);
  await id(page, 'booking-place-home').click();
  await id(page, `booking-service-${s.service}`).click();
  await expect(id(page, 'map-failed')).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'booking-home-ask')).toBeVisible();

  const desk = await device();
  await stubMap(desk, true);
  await ownerOn(desk, mode, s.owner.email, s.owner.password);
  await desk.goto('/appointment/new?kind=booking');
  await id(desk, 'appt-place-home').click();
  await id(desk, 'customer-search').fill('Rania');
  await id(desk, 'customer-result-Rania Karim').click();
  await id(desk, `pick-service-${s.service}`).click();
  await id(desk, 'home-new-address').click();
  await id(desk, 'home-address-form-building').fill('Tower 3');
  await id(desk, 'home-address-form-area').fill('Marina');
  await id(desk, 'home-address-form-city').fill('Dubai');
  await id(desk, 'home-fee').fill('25');
  await id(desk, 'staff-Aisha').click();
  await id(desk, `date-${DAY}`).click();
  await id(desk, 'slot-15:00').click();
  await id(desk, 'appointment-submit').click();
  await expect(id(desk, 'booking-saved')).toBeVisible();
  const { data } = await admin
    .from('home_visits')
    .select('fee_minor, lat')
    .eq('branch_id', s.owner.branchId)
    .single();
  expect(data).toMatchObject({ fee_minor: 2_500, lat: null });
});

test('the front desk changes the address before the visit; the fee is worked out again', async ({
  page,
  mode,
}) => {
  const s = await homeSalon(mode);
  await stubMap(page);
  const visit = await bookHome(s);
  const { error } = await s.owner.client.rpc('save_address', {
    p: {
      branch_id: s.owner.branchId,
      customer_id: s.customerId,
      country_code: 'AE',
      lines: { building: 'Office 5', area: 'Al Quoz', city: 'Dubai' },
      ...north(3),
    },
  });
  expect(error).toBeNull();
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await tab(page, 'queue');
  await id(page, 'queue-day-week').click();
  await idStarts(page, 'queue-more-').first().click();
  await id(page, 'action-change-address').click();
  await idStarts(page, 'home-saved-').filter({ hasText: 'Office 5' }).click();
  await expect(id(page, 'home-quote')).toContainText('AED 9.00');
  await id(page, 'change-address-save').click();
  await expect
    .poll(
      async () =>
        (await admin.from('home_visits').select('fee_minor').eq('appointment_id', visit).single())
          .data?.fee_minor,
    )
    .toBe(900);
});

test('on Starter, Home Service is part of Advanced', async ({ page, mode }) => {
  test.skip(!process.env.E2E_PLANS, 'switches the plans on for the whole database');
  await admin.from('platform_settings').update({ new_plans_on: true }).eq('id', true);
  const owner = await createOwner(mode);
  const { error } = await admin
    .from('subscriptions')
    .update({ plan: 'starter', period_months: 3 })
    .eq('business_id', owner.businessId);
  expect(error).toBeNull();
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/settings/home-service');
  await expect(id(page, 'locked-home_service')).toBeVisible();
  await page.goto('/appointment/new?kind=booking');
  await expect(id(page, `pick-service-${SERVICE[mode].name}`)).toBeVisible();
  await expect(id(page, 'appt-place-home')).toHaveCount(0);
});
