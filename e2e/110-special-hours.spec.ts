/**
 * Special Hours (owner's brief of 22 Dec 2026): closed days, special opening hours past midnight, breaks, usual hours
 * and when the day ends. Nothing changes until the owner adds something; bookings that no longer fit are listed, never
 * cancelled by themselves; customers see the notice and are offered no time the salon is closed.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn, pickDate, queueView, staffOn, tab, text } from './support/ui';

const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

async function openHours(page: Page) {
  await tab(page, 'more');
  await id(page, 'more-hours').click();
  await expect(id(page, 'hours-tabs-special')).toBeVisible();
}

async function book(owner: Owner, service: string, date: string, time: string, guest: string): Promise<string> {
  const { data: s } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', service).single();
  const { data, error } = await owner.client.rpc('create_appointment', {
    p: { branch_id: owner.branchId, kind: 'booking', guest_name: guest, service_ids: [s!.id], scheduled_at: new Date(`${date}T${time}:00+04:00`).toISOString() },
  });
  expect(error).toBeNull();
  return data as string;
}

async function bookingPage(owner: Owner): Promise<string> {
  const { error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
  expect(error).toBeNull();
  const { data } = await admin.from('branches').select('booking_slug').eq('id', owner.branchId).single();
  return `/b/${data!.booking_slug}`;
}

test('a closed day: the booking on it is listed, not cancelled; customers see the notice and cannot pick the day', async ({ page, browser, mode }) => {
  const owner = await createOwner(mode);
  const day = dubaiDate(3);
  const open = dubaiDate(4);
  const link = await bookingPage(owner);
  const appointment = await book(owner, SERVICE[mode].name, day, '12:00', 'Omar Guest');

  await ownerOn(page, mode, owner.email, owner.password);
  await openHours(page);
  await id(page, 'hours-add').click();
  await id(page, 'hours-kind-closed').click();
  await id(page, 'hours-name').fill('Painting');
  await pickDate(page, 'hours-from', day, dubaiDate(0));
  await id(page, 'hours-save').click();

  // The booking no longer fits: the owner decides, and it stays booked until then.
  const card = id(page, `hours-booking-${appointment}`);
  await expect(card).toContainText('Omar Guest');
  await expect(card).toContainText('Closed That Day');
  const status = async () => (await admin.from('appointments').select('status').eq('id', appointment).single()).data!.status;
  expect(await status()).toBe('booked');
  await id(page, `hours-booking-cancel-${appointment}`).click();
  await id(page, `hours-booking-cancel-yes-${appointment}`).click();
  await expect.poll(status).toBe('cancelled');
  await id(page, 'hours-bookings-done').click();
  await expect(idStarts(page, 'hours-row-').first()).toContainText('Painting');

  // Home says it is coming.
  await page.goto('/');
  await expect(id(page, 'home-hours')).toContainText('Painting');

  // The customer: the notice, and no button for that day.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(link);
  await expect(id(visitor, 'booking-hours')).toContainText('Closed on');
  await expect(id(visitor, 'booking-hours')).toContainText('Painting');
  await expect(id(visitor, `booking-day-${open}`)).toHaveCount(1);
  await expect(id(visitor, `booking-day-${day}`)).toHaveCount(0);
});

test('a night until 2 AM: one business day, times after midnight name their real day', async ({ page, browser, mode }) => {
  const owner = await createOwner(mode);
  const link = await bookingPage(owner);
  const day = dubaiDate(2);
  await ownerOn(page, mode, owner.email, owner.password);
  await openHours(page);
  await id(page, 'hours-add').click();
  await id(page, 'hours-kind-open').click();
  await id(page, 'hours-name').fill('Late Night');
  await pickDate(page, 'hours-from', day, dubaiDate(0));
  await id(page, 'hours-ranges-0-from').click();
  await id(page, 'hours-ranges-0-from-h20').click();
  await id(page, 'hours-ranges-0-from').click();
  await id(page, 'hours-ranges-0-to').click();
  await id(page, 'hours-ranges-0-to-h2').click();
  await id(page, 'hours-save').click();
  await expect(idStarts(page, 'hours-row-').first()).toContainText('Late Night');
  await expect
    .poll(async () => (await admin.from('special_hours').select('hours, day_end_min').eq('branch_id', owner.branchId)).data)
    .toEqual([{ hours: [[1200, 1560]], day_end_min: 240 }]);

  const visitor = await (await browser.newContext({ locale: 'en-US' })).newPage();
  await visitor.goto(link);
  await id(visitor, `booking-service-${SERVICE[mode].name}`).click();
  await id(visitor, `booking-day-${day}`).click();
  await expect(id(visitor, 'booking-time-20:00')).toBeVisible();
  await expect(id(visitor, 'booking-time-19:30')).toHaveCount(0);
  const next = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${dubaiDate(3)}T12:00:00Z`));
  await expect(id(visitor, 'booking-time-01:00')).toHaveAttribute('aria-label', `${next} 1:00 AM`);
  await id(visitor, 'booking-time-01:00').click();
  await id(visitor, 'field-name').fill('Night Guest');
  await id(visitor, 'field-phone').fill('+971501234567');
  await id(visitor, 'booking-submit').click();
  await expect(id(visitor, 'my-booking')).toBeVisible();
  // 1 AM the next morning, kept with the night it belongs to.
  await expect
    .poll(async () => (await admin.from('appointments').select('business_date, scheduled_at').eq('branch_id', owner.branchId)).data?.map((a) => [a.business_date, new Date(a.scheduled_at).toISOString()]))
    .toEqual([[day, `${day}T21:00:00.000Z`]]);
});

test('a break stops bookings at that time and shows on the calendar; staff see it but cannot change it', async ({ page, browser, mode }) => {
  const owner = await createOwner(mode);
  const stylist = await createStaff(owner, 'staff', { name: `Sami ${mode}` });
  const day = dubaiDate(1);
  await ownerOn(page, mode, owner.email, owner.password);
  await openHours(page);
  await id(page, 'hours-tabs-breaks').click();
  await id(page, 'break-add').click();
  await id(page, 'break-kind-lunch').click();
  await id(page, 'break-save').click();
  await expect(idStarts(page, 'break-row-').first()).toContainText('Lunch Break');
  const { data: kept } = await admin.from('branch_breaks').select('weekdays, from_min, to_min').eq('branch_id', owner.branchId).single();
  expect(kept!.weekdays).toContain(weekdayOf(day));
  const slot = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

  await page.goto('/queue');
  await queueView(page, 'calendar');
  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(idStarts(page, 'cal-break-').first()).toContainText('Lunch Break');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, `pick-service-${SERVICE[mode].name}`).click();
  await id(page, `date-${day}`).click();
  await expect(id(page, `slot-${slot(kept!.to_min)}`)).toBeEnabled();
  // Not offered, or shown as taken: either way it cannot be picked.
  const during = id(page, `slot-${slot(kept!.from_min)}`);
  if (await during.count()) await expect(during).toHaveAttribute('aria-disabled', 'true');

  const staffPage = await (await browser.newContext()).newPage();
  await staffOn(staffPage, mode, owner.code, stylist.username, stylist.password);
  await openHours(staffPage);
  await expect(id(staffPage, 'hours-add')).toHaveCount(0);
  await id(staffPage, 'hours-tabs-breaks').click();
  await expect(id(staffPage, 'break-add')).toHaveCount(0);
  await expect(text(staffPage, 'Lunch Break').first()).toBeVisible();
});

test('usual hours past midnight move the end of the day, from the settings', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  const key = DAYS[weekdayOf(dubaiDate(1))]!;
  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/settings/hours');
  await id(page, `usual-${key}`).click();
  await id(page, `usual-${key}-ranges-0-to`).click();
  await id(page, `usual-${key}-ranges-0-to-h1`).click();
  await expect(id(page, 'usual-day-end')).toContainText('4:00');
  await id(page, 'usual-save').click();
  await expect(text(page, 'Usual hours saved')).toBeVisible();
  await expect
    .poll(async () => (await admin.from('branch_week_hours').select('weekday, hours').eq('branch_id', owner.branchId)).data)
    .toEqual([{ weekday: weekdayOf(dubaiDate(1)), hours: [[600, 1500]] }]);
  await expect
    .poll(async () => (await admin.from('branch_day_rules').select('day_end_min').eq('branch_id', owner.branchId)).data?.map((r) => r.day_end_min))
    .toContain(240);
});
