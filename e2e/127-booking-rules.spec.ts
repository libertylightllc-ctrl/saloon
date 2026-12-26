/**
 * Release 7 A-1: the owner's booking rules, a booking the salon confirms or declines, add-ons on the page and at
 * checkout, a price by person, and the waitlist from a full day to the offer.
 */
import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { catchWhatsApp, ok } from './support/petSalon';
import { addOns, fillDay, openPage, salon7, visitorDetails } from './support/salon7';
import { id, ownerOn, staffOn, tab, text } from './support/ui';

test('Booking Rules: the owner sets them, a request waits, the front desk confirms one and declines one', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/settings/branch');
  await id(page, 'open-booking-rules').click();
  await id(page, 'rule-notice-120').click();
  await id(page, 'rule-ahead-60').click();
  await id(page, 'rule-approve').click();
  await id(page, 'rule-answer-4').click();
  await id(page, 'booking-rules-save').click();
  await expect(text(page, 'Booking rules saved')).toBeVisible();
  const rules = ok(await admin.from('booking_rules').select('min_notice_min, days_ahead, approve_first, answer_hours').eq('branch_id', s.owner.branchId).single());
  expect(rules).toEqual({ min_notice_min: 120, days_ahead: 60, approve_first: true, answer_hours: 4 });

  const visitor = await device();
  const ask = async (name: string, phone: string, time: string) => {
    await openPage(visitor, s);
    await id(visitor, `booking-service-${s.service}`).click();
    await id(visitor, `booking-day-${dubaiDate(3)}`).click();
    await id(visitor, `booking-time-${time}`).click();
    await visitorDetails(visitor, name, phone);
    await expect(id(visitor, 'booking-request-hint')).toContainText('4 h');
    await id(visitor, 'booking-submit').click();
    await expect(id(visitor, 'my-booking-status')).toHaveText('Waiting For The Salon');
    await expect(id(visitor, 'my-booking-waiting')).toBeVisible();
  };
  await ask('Omar Visitor', '+971 50 765 4321', '12:00');

  const desk = await device();
  await staffOn(desk, mode, s.owner.code, s.front.username, s.front.password);
  await tab(desk, 'queue');
  const card = id(desk, 'request-Omar Visitor');
  await expect(card).toContainText(s.service);
  await id(desk, 'request-confirm').click();
  await expect(id(desk, 'request-confirmed')).toContainText('Omar Visitor');
  await id(desk, 'request-done').click();
  await expect(card).toHaveCount(0);
  await visitor.reload();
  await expect(id(visitor, 'my-booking-status')).toHaveText('You’re Booked');

  await ask('Lina Visitor', '+971 50 765 4322', '14:00');
  await expect(id(desk, 'request-Lina Visitor')).toBeVisible({ timeout: 30_000 });
  await id(desk, 'request-decline').click();
  await id(desk, 'request-reason').fill('Team training');
  await id(desk, 'request-decline-confirm').click();
  await expect(id(desk, 'request-declined')).toContainText('Lina Visitor');
  await visitor.reload();
  await expect(id(visitor, 'my-booking-status')).toHaveText('Not Confirmed');
  await expect(id(visitor, 'my-booking-ended')).toBeVisible();
  await expect(id(visitor, 'my-booking')).not.toContainText('Team training');
  // Her time is free again.
  const slots = ok(await admin.rpc('public_booking_times', { p_slug: s.slug, p_date: dubaiDate(3), p_services: [s.serviceId] })) as unknown[];
  expect(JSON.stringify(slots)).toContain(new Date(`${dubaiDate(3)}T14:00:00+04:00`).toISOString().slice(0, 16));
});

test('Add-ons: made in the service, chosen online, taken at checkout on their own lines', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/services/form?id=${s.serviceId}`);
  await id(page, 'add-on-group-add').click();
  await id(page, 'add-on-group-name-1').fill('Hair Length');
  await id(page, 'add-on-name-1-1').fill('Long');
  await id(page, 'add-on-price-1-1').fill('30');
  await id(page, 'add-on-minutes-1-1').fill('30');
  await id(page, 'service-save').click();
  await expect.poll(async () => (await admin.from('service_options').select('name, price_minor, minutes').eq('business_id', s.owner.businessId)).data).toEqual([
    { name: 'Long', price_minor: 3_000, minutes: 30 },
  ]);

  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, `booking-service-${s.service}`).click();
  await expect(id(visitor, 'booking-summary')).toContainText('80.00');
  await id(visitor, 'booking-add-on-Long').click();
  await expect(id(visitor, 'booking-summary')).toContainText('110.00');
  await id(visitor, `booking-day-${dubaiDate(1)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'booked-add-on-Long')).toBeVisible();
  const visit = ok(await admin.from('appointments').select('id, duration_min').eq('branch_id', s.owner.branchId).eq('source', 'app').single())!;
  expect(visit.duration_min).toBe(90);

  await page.goto(`/sale?appointment=${visit.id}`);
  await id(page, 'checkout').click();
  await expect(id(page, 'line-add-on-Long')).toContainText('30.00');
  await expect(id(page, 'checkout-due')).toContainText('110.00');
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = ok(
    await admin.from('sales').select('total_minor, sale_lines(name_snapshot, kind, line_total_minor, option_of)').eq('branch_id', s.owner.branchId).single(),
  )!;
  expect(sale.total_minor).toBe(11_000);
  expect(sale.sale_lines).toHaveLength(2);
  expect(sale.sale_lines.find((l) => l.name_snapshot === 'Long')).toMatchObject({ kind: 'custom', line_total_minor: 3_000 });
});

test('Price By Person: From on the page, exact for the person, and the same at checkout', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/services/form?id=${s.serviceId}`);
  await id(page, 'person-price-Sara').fill('120');
  await id(page, 'person-minutes-Sara').fill('75');
  await id(page, 'service-save').click();
  await expect.poll(async () => (await admin.from('service_staff_prices').select('employee_id, price_minor, duration_min').eq('business_id', s.owner.businessId)).data).toEqual([
    { employee_id: s.saraId, price_minor: 12_000, duration_min: 75 },
  ]);

  const visitor = await device();
  await openPage(visitor, s);
  await expect(id(visitor, `booking-service-${s.service}`)).toContainText(/From.*80\.00/);
  await id(visitor, `booking-service-${s.service}`).click();
  await id(visitor, 'booking-staff-Sara').click();
  await expect(id(visitor, `booking-service-${s.service}`)).toContainText('120.00');
  await expect(id(visitor, 'booking-summary')).toContainText('120.00');
  await id(visitor, `booking-day-${dubaiDate(1)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking')).toBeVisible();
  const visit = ok(await admin.from('appointments').select('id, duration_min').eq('branch_id', s.owner.branchId).eq('source', 'app').single())!;
  expect(visit.duration_min).toBe(75);
  await page.goto(`/sale?appointment=${visit.id}`);
  await id(page, 'checkout').click();
  await expect(id(page, 'checkout-due')).toContainText('120.00');
});

test('Waitlist: a full day, a cancelled booking, an alert and the offer on WhatsApp', async ({ page, mode, device }) => {
  const s = await salon7(mode, { waitlist_on: true });
  const day = dubaiDate(3);
  const evening = await fillDay(s, day);

  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, `booking-service-${s.service}`).click();
  await id(visitor, `booking-day-${day}`).click();
  await expect(id(visitor, 'booking-full-day')).toBeVisible();
  await id(visitor, 'booking-part-evening').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-join-waitlist').click();
  await expect(id(visitor, 'booking-on-waitlist')).toBeVisible();

  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await tab(page, 'more');
  await id(page, 'more-waitlist').click();
  const card = id(page, 'waiting-Omar Visitor');
  await expect(card).toContainText(s.service);
  await expect(id(page, 'waiting-offer-Omar Visitor')).toBeDisabled();

  ok(await s.owner.client.rpc('cancel_appointment', { p_id: evening, p_reason: 'Customer called' }));
  await page.goto('/notifications');
  await text(page, 'A time is free for the waitlist').click();
  await expect(card).toContainText('A Time Is Free', { timeout: 30_000 });
  const opened = await catchWhatsApp(page);
  await id(page, 'waiting-offer-Omar Visitor').click();
  await id(page, 'booking-time-18:00').click();
  await id(page, 'waitlist-send').click();
  const [message] = await opened();
  expect(message).toContain('wa.me/971507654321');
  expect(message).toContain('Hello Omar Visitor');
  expect(message).toContain(s.service);
  await expect(card).toContainText('Offered');

  // Someone the team adds itself, taken off again.
  await id(page, 'waiting-remove-Omar Visitor').click();
  await id(page, 'waiting-remove-Omar Visitor').click();
  await expect(card).toHaveCount(0);
});
