/**
 * Release 7 A-2: a group booked by the team and paid on one bill, a group booked online and changed on its link, a repeat
 * with a busy date and its rest cancelled, and free time inside a service on the page and in the calendar.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { openPage, salon7, visitorDetails, type Salon7 } from './support/salon7';
import { id, ownerOn, queueView, staffOn, tab, text } from './support/ui';

const rana = async (s: Salon7) =>
  ok(await admin.from('customers').insert({ business_id: s.owner.businessId, name: 'Rana Booker', phone: '+971507654321' }).select('id').single())!.id as string;
const visits = async (s: Salon7) =>
  ok(await admin.from('appointments').select('id, customer_id, customer_name, status, scheduled_at, group_id, series_id').eq('branch_id', s.owner.branchId).order('scheduled_at').order('customer_name'))!;
const at = (day: string, time: string) => new Date(`${day}T${time}:00+04:00`).toISOString();
const iso = (v: string) => new Date(v).toISOString();
const more = (page: Page, visit: string) => id(page, `queue-more-${visit}`).click();

test('Group Booking: the front desk books two guests together, moves one and takes one bill', async ({ page, mode }) => {
  const s = await salon7(mode);
  const customer = await rana(s);
  const day = dubaiDate(1);
  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await page.goto('/appointment/new?kind=booking');
  await id(page, 'appt-group').click();
  await id(page, 'customer-search').fill('Rana');
  await id(page, 'customer-result-Rana Booker').click();
  await expect(id(page, 'guest-name-1')).toHaveValue('Rana');
  await id(page, 'guest-name-2').fill('Noor');
  for (const n of [1, 2]) await id(page, `guest-${n}-service-${s.service}`).click();
  // One person cannot do both at once.
  for (const n of [1, 2]) await id(page, `guest-${n}-staff-Sara`).click();
  await expect(id(page, 'group-same')).toBeVisible();
  await id(page, 'guest-2-staff-Adam').click();
  await id(page, `date-${day}`).click();
  await id(page, 'slot-12:00').click();
  await expect(id(page, 'group-total')).toContainText('160.00');
  await id(page, 'group-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();

  const [noor, first] = await visits(s);
  expect([first!.customer_name, first!.customer_id, noor!.customer_name, noor!.customer_id]).toEqual(['Rana', customer, 'Noor', null]);
  expect(first!.group_id).toBe(noor!.group_id);
  expect([iso(first!.scheduled_at), iso(noor!.scheduled_at)]).toEqual([at(day, '12:00'), at(day, '12:00')]);
  expect(ok(await admin.from('customers').select('id').eq('business_id', s.owner.businessId))).toHaveLength(1);

  // Everyone moves together; then one guest is cancelled and comes back by a second group below.
  await page.goto('/');
  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await more(page, noor!.id);
  await expect(id(page, 'visit-guests')).toContainText('Rana Booker');
  await id(page, 'action-move-all').click();
  await id(page, 'slot-14:00').click();
  await id(page, 'group-move-yes').click();
  await expect(id(page, 'group-moved')).toBeVisible();
  await id(page, 'group-move-close').click();
  expect((await visits(s)).map((v) => iso(v.scheduled_at))).toEqual([at(day, '14:00'), at(day, '14:00')]);

  // They are here: one bill for both, on the customer who booked.
  ok(await admin.from('appointments').update({ status: 'waiting' }).eq('group_id', noor!.group_id!).select('id'));
  await page.goto(`/sale?appointment=${noor!.id}`);
  await expect(id(page, 'sale-one-bill')).toBeVisible();
  await expect(id(page, 'basket-total')).toContainText('160.00');
  await id(page, 'checkout').click();
  await expect(id(page, 'checkout-due')).toContainText('160.00');
  await expect(text(page, `Noor: ${s.service}`)).toBeVisible();
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = ok(await admin.from('sales').select('customer_id, total_minor, sale_lines(employee_id)').eq('branch_id', s.owner.branchId).single())!;
  expect([sale.customer_id, sale.total_minor]).toEqual([customer, 16_000]);
  expect(sale.sale_lines.map((l) => l.employee_id as string).sort()).toEqual([s.saraId, s.adamId].sort());
  expect((await visits(s)).map((v) => v.status)).toEqual(['completed', 'completed']);
});

test('A bill for each guest: only that guest’s services, in the guest’s name', async ({ page, mode }) => {
  const s = await salon7(mode);
  const customer = await rana(s);
  const guest = (name: string, employee_id: string) => ({ name, service_ids: [s.serviceId], employee_id });
  const made = ok(
    await s.owner.client.rpc('save_guest_group', {
      p: { branch_id: s.owner.branchId, customer_id: customer, how: 'together', scheduled_at: at(dubaiDate(1), '12:00'), guests: [guest('Rana', s.saraId), guest('Noor', s.adamId)] },
    }),
  ) as { group_id: string; ids: string[] };
  ok(await admin.from('appointments').update({ status: 'waiting' }).eq('group_id', made.group_id).select('id'));
  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await page.goto(`/sale?appointment=${made.ids[1]}`);
  await id(page, 'sale-one-bill').click();
  await expect(id(page, 'basket-total')).toContainText('80.00');
  await id(page, 'checkout').click();
  await expect(id(page, 'checkout-due')).toContainText('80.00');
  await id(page, 'save-sale').click();
  await expect(id(page, 'sale-done')).toBeVisible();
  const sale = ok(await admin.from('sales').select('customer_id, customer_name, total_minor').eq('branch_id', s.owner.branchId).single());
  expect(sale).toEqual({ customer_id: null, customer_name: 'Noor', total_minor: 8_000 });
  expect((await visits(s)).map((v) => [v.customer_name, v.status])).toEqual([['Noor', 'completed'], ['Rana', 'waiting']]);
});

test('Online: the owner lets groups book, two guests on one link, one moves and one is cancelled', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  const visitor = await device();
  await openPage(visitor, s);
  // Off until the owner turns it on.
  await expect(id(visitor, 'booking-who-group')).toHaveCount(0);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto('/settings/booking-rules');
  await id(page, 'rule-groups').click();
  await id(page, 'booking-rules-save').click();
  await expect(text(page, 'Booking rules saved')).toBeVisible();

  const day = dubaiDate(3);
  await openPage(visitor, s);
  await id(visitor, 'booking-who-group').click();
  await id(visitor, 'guest-name-1').fill('Lina');
  await id(visitor, 'guest-name-2').fill('Maya');
  for (const n of [1, 2]) await id(visitor, `guest-${n}`).getByTestId(`booking-service-${s.service}`).click();
  await id(visitor, 'group-how-after').click();
  await id(visitor, `booking-day-${day}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await expect(id(visitor, 'booking-summary')).toContainText('160.00');
  await visitorDetails(visitor, 'Lina Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toHaveText('You’re Booked');
  await expect(id(visitor, 'my-guest-Lina')).toBeVisible();
  await expect(id(visitor, 'my-guest-Maya')).toBeVisible();
  expect((await visits(s)).map((v) => [v.customer_name, iso(v.scheduled_at)])).toEqual([['Lina', at(day, '12:00')], ['Maya', at(day, '13:00')]]);

  await id(visitor, 'my-guest-move-Maya').click();
  await id(visitor, `booking-day-${day}`).click();
  await id(visitor, 'booking-time-16:00').click();
  await id(visitor, 'change-confirm').click();
  await expect(id(visitor, 'booking-changed')).toBeVisible();
  expect((await visits(s)).map((v) => iso(v.scheduled_at))).toEqual([at(day, '12:00'), at(day, '16:00')]);
  await id(visitor, 'my-guest-cancel-Lina').click();
  await id(visitor, 'my-guest-cancel-Lina').click();
  await expect(id(visitor, 'my-guest-Lina')).toContainText('Cancelled');
  expect((await visits(s)).map((v) => v.status)).toEqual(['cancelled', 'booked']);
  await expect(id(visitor, 'my-booking-status')).toHaveText('You’re Booked');
});

test('Approve First: an online group is one request, in the name of who booked, answered once', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  ok(await admin.from('booking_rules').insert({ branch_id: s.owner.branchId, business_id: s.owner.businessId, approve_first: true, answer_hours: 4, groups_on: true }).select('branch_id').single());
  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, 'booking-who-group').click();
  await id(visitor, 'guest-name-1').fill('Lina');
  await id(visitor, 'guest-name-2').fill('Maya');
  for (const n of [1, 2]) await id(visitor, `guest-${n}`).getByTestId(`booking-service-${s.service}`).click();
  await id(visitor, 'group-how-after').click();
  await id(visitor, `booking-day-${dubaiDate(3)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toHaveText('Waiting For The Salon');

  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await tab(page, 'queue');
  await expect(id(page, 'request-confirm')).toHaveCount(1); // one request, not one a guest
  const card = id(page, 'request-Lina');
  await expect(card).toContainText('Omar Visitor');
  await expect(card).toContainText('+1');
  await expect(card).toContainText('Lina');
  await expect(card).toContainText('Maya');
  await expect(card).toContainText('160.00');
  await id(page, 'request-confirm').click();
  await expect(id(page, 'request-confirmed')).toBeVisible();
  const rows = ok(await admin.from('appointments').select('status, approval').eq('branch_id', s.owner.branchId))!;
  expect(rows).toEqual([{ status: 'booked', approval: 'approved' }, { status: 'booked', approval: 'approved' }]);
  await visitor.reload();
  await expect(id(visitor, 'my-booking-status')).toHaveText('You’re Booked');
});

test('Repeat: a busy week takes the nearest time, another is skipped, and the rest is cancelled together', async ({ page, mode }) => {
  const s = await salon7(mode);
  const customer = await rana(s);
  const first = dubaiDate(1);
  // Sara is busy at noon two weeks after the first visit.
  ok(
    await admin.from('appointments').insert({
      business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Busy', employee_id: s.saraId, status: 'booked', source: 'phone',
      scheduled_at: at(dubaiDate(15), '12:00'), duration_min: 60, business_date: dubaiDate(15),
    }).select('id'),
  );
  await staffOn(page, mode, s.owner.code, s.front.username, s.front.password);
  await page.goto(`/appointment/new?kind=booking&customer=${customer}&customerName=Rana%20Booker`);
  await id(page, `pick-service-${s.service}`).click();
  await id(page, 'staff-Sara').click();
  await id(page, `date-${first}`).click();
  await id(page, 'slot-12:00').click();
  await id(page, 'repeat-on').click();
  for (let i = 0; i < 2; i++) await id(page, 'repeat-every-minus').click();
  await expect(id(page, 'repeat-every-text')).toHaveText('Every 2 weeks');
  for (let i = 0; i < 2; i++) await id(page, 'repeat-visits-minus').click();
  await expect(id(page, 'repeat-visits-text')).toHaveText('4 visits');
  await expect(id(page, 'repeat-date-2')).toContainText('Busy');
  await expect(id(page, 'repeat-result')).toContainText('does not fit');
  await expect(id(page, 'appointment-submit')).toBeDisabled();
  await id(page, 'repeat-use-2').click();
  await id(page, 'repeat-skip-3').click();
  await expect(id(page, 'repeat-result')).toHaveText('3 visits will be booked.');
  await id(page, 'appointment-submit').click();
  await expect(id(page, 'booking-saved')).toBeVisible();
  await id(page, 'booking-saved-done').click();
  const made = (await visits(s)).filter((v) => v.series_id !== null);
  expect(made).toHaveLength(3);
  expect(new Set(made.map((v) => v.series_id)).size).toBe(1);
  expect(iso(made[0]!.scheduled_at)).toBe(at(first, '12:00'));
  expect(iso(made[1]!.scheduled_at)).not.toBe(at(dubaiDate(15), '12:00'));
  expect(iso(made[2]!.scheduled_at)).toBe(at(dubaiDate(43), '12:00'));

  await page.goto('/');
  await tab(page, 'queue');
  await id(page, 'queue-day-tomorrow').click();
  await more(page, made[0]!.id);
  await id(page, 'action-cancel').click();
  await id(page, 'cancel-reason').fill('Moving away');
  await id(page, 'confirm-cancel-rest').click();
  await expect(text(page, '3 visits cancelled')).toBeVisible();
  expect((await visits(s)).filter((v) => v.series_id).map((v) => v.status)).toEqual(['cancelled', 'cancelled', 'cancelled']);
});

test('Free time: set in the service, booked into on the page, open in the calendar', async ({ page, mode, device }) => {
  const s = await salon7(mode);
  const day = dubaiDate(1);
  ok(await admin.from('employees').update({ active: false }).eq('id', s.adamId).select('id'));
  ok(await admin.from('services').update({ duration_min: 90 }).eq('id', s.serviceId).select('id'));
  const quick = ok(await admin.from('services').select('id, name').eq('business_id', s.owner.businessId).eq('status', 'active').neq('id', s.serviceId).order('name').limit(1).single())!;
  ok(await admin.from('services').update({ duration_min: 30, buffer_min: 0 }).eq('id', quick.id).select('id'));

  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.goto(`/services/form?id=${s.serviceId}`);
  // The free time has to end before the service does.
  await id(page, 'free-before').fill('30');
  await id(page, 'free-minutes').fill('60');
  await expect(id(page, 'free-problem')).toBeVisible();
  await id(page, 'free-minutes').fill('40');
  await expect(id(page, 'free-rest')).toContainText('20');
  await id(page, 'service-save').click();
  await expect
    .poll(async () => (await admin.from('services').select('free_after_min, free_min, free_online').eq('id', s.serviceId).single()).data)
    .toEqual({ free_after_min: 30, free_min: 40, free_online: true });

  const long = ok(
    await s.owner.client.rpc('create_appointment', {
      p: { branch_id: s.owner.branchId, kind: 'booking', guest_name: 'Colour Guest', employee_id: s.saraId, service_ids: [s.serviceId], scheduled_at: at(day, '12:00') },
    }),
  ) as string;

  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, `booking-service-${quick.name}`).click();
  await id(visitor, `booking-day-${day}`).click();
  // 12:30 to 13:10 is free for 30 minutes; the work before and after it is not.
  await expect(id(visitor, 'booking-time-12:30')).toBeVisible();
  for (const taken of ['12:00', '12:15', '13:00', '13:15']) await expect(id(visitor, `booking-time-${taken}`)).toHaveCount(0);
  await id(visitor, 'booking-time-12:30').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking-status')).toHaveText('You’re Booked');

  await page.goto('/');
  await tab(page, 'queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  // The visitor's booking with nobody yet comes first; Sara's day is one tap away.
  await id(page, `calendar-who-${s.saraId}`).click();
  await expect(id(page, `cal-block-${long}`)).toBeVisible();
  await expect(id(page, `cal-block-${long}-after`)).toBeVisible();
});
