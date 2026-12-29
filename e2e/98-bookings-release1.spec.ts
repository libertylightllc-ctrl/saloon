/**
 * Bookings release 1 (owner's brief, 15 Dec 2026): WhatsApp messages for bookings (after saving, from a booking, and
 * Home's Tomorrow's Bookings), moving a booking (staff, a stylist, a drag on the calendar, the customer online), and
 * Queue's calendar. WhatsApp opens on the salon's own phone (wa.me): the page's window.open is caught, so the tests read
 * the exact link and message instead of leaving the page.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, KUWAIT, staffEmail, userClient, type Owner } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn, queueView, snap, staffOn, tab, text, shownPerson } from './support/ui';

/** Records the links the page opens (WhatsApp) instead of opening them. */
async function catchOpens(page: Page) {
  await page.addInitScript(() => {
    const w = window as Window & { __opened?: string[] };
    w.__opened = [];
    w.open = ((url?: string | URL) => {
      w.__opened!.push(String(url));
      return null;
    }) as typeof window.open;
  });
}

/** The last WhatsApp link opened: the number and the message. */
async function lastWhatsApp(page: Page): Promise<{ to: string; message: string }> {
  await expect.poll(() => page.evaluate(() => (window as Window & { __opened?: string[] }).__opened?.length ?? 0)).toBeGreaterThan(0);
  const url = await page.evaluate(() => (window as Window & { __opened?: string[] }).__opened!.at(-1)!);
  const m = /^https:\/\/wa\.me\/(\d+)\?text=(.*)$/.exec(url);
  expect(m, url).not.toBeNull();
  return { to: m![1]!, message: decodeURIComponent(m![2]!) };
}

/** A date `days` from today in a time zone, as YYYY-MM-DD. */
const dateIn = (tz: string, days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(Date.now() + days * 86_400_000));

async function serviceId(owner: Owner, name: string): Promise<string> {
  const { data, error } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', name).single();
  if (error) throw error;
  return data.id as string;
}

async function newCustomer(owner: Owner, name: string, phone: string | null, language: string | null = null) {
  const { data, error } = await admin
    .from('customers')
    .insert({ business_id: owner.businessId, name, phone, language })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

/** A booking made through the app's own function, at a salon date and time ("+04:00" for Dubai). */
async function book(
  owner: Owner,
  o: { service: string; days: number; time: string; employeeId?: string | null; customerId?: string; guest?: string; tz?: string; offset?: string },
): Promise<string> {
  const at = new Date(`${dateIn(o.tz ?? 'Asia/Dubai', o.days)}T${o.time}:00${o.offset ?? '+04:00'}`).toISOString();
  const { data, error } = await owner.client.rpc('create_appointment', {
    p: {
      branch_id: owner.branchId,
      kind: 'booking',
      customer_id: o.customerId ?? null,
      guest_name: o.customerId ? null : (o.guest ?? 'Guest'),
      service_ids: [await serviceId(owner, o.service)],
      employee_id: o.employeeId ?? null,
      scheduled_at: at,
    },
  });
  if (error) throw error;
  return data as string;
}

async function appointment(appointmentId: string) {
  const { data, error } = await admin
    .from('appointments')
    .select('scheduled_at, employee_id, booking_token, deposit_minor, deposit_status, business_date')
    .eq('id', appointmentId)
    .single();
  if (error) throw error;
  return data;
}

/** The salon's local "HH:mm" of an instant. */
const clock = (iso: string, tz = 'Asia/Dubai') =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));

/** Opens a booking's menu from Queue → List → Week. */
async function openBooking(page: Page, customer: string) {
  await tab(page, 'queue');
  await id(page, 'queue-day-week').click();
  const row = idStarts(page, 'queue-row-').filter({ hasText: customer });
  await expect(row).toBeVisible();
  await row.locator('[data-testid^="queue-more-"]').click();
}

test('after saving a booking the front desk sends it on WhatsApp; no number, no sending', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  await createStaff(owner, 'staff', { name: svc.staff });
  await newCustomer(owner, 'Kenji Sato', '+971 50 111 2233');
  await catchOpens(page);
  await ownerOn(page, mode, owner.email, owner.password);

  await tab(page, 'queue');
  await id(page, 'queue-new').click();
  await id(page, 'appt-kind-booking').click();
  await id(page, 'customer-search').fill('Kenji');
  await id(page, 'customer-result-Kenji Sato').click();
  await id(page, `pick-service-${svc.name}`).click();
  await id(page, `staff-${svc.staff}`).click();
  await id(page, `date-${dateIn('Asia/Dubai', 2)}`).click();
  await id(page, 'slot-12:00').click();
  await id(page, 'appointment-submit').click();

  // Booking Saved: Send On WhatsApp and Copy Message.
  await expect(id(page, 'booking-saved')).toContainText('Send Kenji Sato the time and their link to change or cancel.');
  await expect(id(page, 'booking-copy-message')).toBeVisible();
  await snap(page, 'booking-saved-sheet', mode);
  await id(page, 'booking-send-whatsapp').click();
  const { to, message } = await lastWhatsApp(page);
  expect(to).toBe('971501112233');
  const { data: saved } = await admin
    .from('appointments')
    .select('id, booking_token')
    .eq('branch_id', owner.branchId)
    .eq('customer_name', 'Kenji Sato')
    .single();
  expect(saved!.booking_token).toMatch(/^[A-Za-z0-9_-]{24}$/);
  expect(message).toContain('Hello Kenji Sato,');
  expect(message).toContain('is confirmed.');
  // The browser here uses a 12-hour clock (en-US), and so does the message.
  expect(message).toMatch(/When: \w+day \d{1,2} \w+ · 12:00 PM/);
  expect(message).toContain(`Services: ${svc.name}`);
  expect(message).toContain(`With: ${svc.staff}`);
  expect(message).toContain('Address: Al Barsha 1, Dubai');
  expect(message).toMatch(/Map:\nhttps:\/\/www\.google\.com\/maps\/\S+/);
  expect(message).toContain(`To change or cancel:\nhttps://www.saloqo.com/booking/${saved!.booking_token}`);
  // Who sent it and when, on the booking.
  await expect(id(page, 'booking-sent')).toContainText(`by ${owner.name}`);
  const { data: logged } = await admin.from('booking_messages').select('kind, language').eq('appointment_id', saved!.id);
  expect(logged).toEqual([{ kind: 'confirmed', language: 'en' }]);
  await id(page, 'booking-saved-done').click();
  await expect(id(page, 'booking-saved')).toHaveCount(0);

  // A customer without a number: the button is there but off, and says why.
  await book(owner, { service: svc.name, days: 2, time: '15:00', customerId: await newCustomer(owner, 'Nadia Nophone', null) });
  await openBooking(page, 'Nadia Nophone');
  await expect(id(page, 'booking-send-whatsapp')).toBeDisabled();
  await expect(id(page, 'booking-no-phone')).toHaveText('Add a phone number to send on WhatsApp');
  await snap(page, 'booking-no-phone', mode);
});

test("Home's Tomorrow's Bookings: hidden when nothing is booked; Send Reminder ticks each one", async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  await catchOpens(page);
  await ownerOn(page, mode, owner.email, owner.password);
  await expect(id(page, 'tab-index')).toBeVisible();
  await expect(id(page, 'home-tomorrow')).toHaveCount(0);

  const kenji = await book(owner, { service: svc.name, days: 1, time: '11:00', customerId: await newCustomer(owner, 'Kenji Sato', '+971 50 111 2233') });
  const guest = await book(owner, { service: svc.name, days: 1, time: '15:00', guest: 'Walk Guest' });
  await page.reload();
  await expect(id(page, 'home-tomorrow')).toBeVisible();
  await expect(id(page, 'home-tomorrow-progress')).toHaveText('Reminders sent: 0 of 2');
  await expect(id(page, `tomorrow-send-${guest}`)).toBeDisabled();
  await expect(id(page, `tomorrow-${guest}`)).toContainText('Add a phone number to send on WhatsApp');
  await id(page, `tomorrow-send-${kenji}`).click();
  const { message } = await lastWhatsApp(page);
  expect(message).toContain('This is a reminder of your booking at');
  await expect(id(page, `tomorrow-sent-${kenji}`)).toContainText('Sent');
  await expect(id(page, 'home-tomorrow-progress')).toHaveText('Reminders sent: 1 of 2');
  await snap(page, 'home-tomorrow', mode);
  const { data } = await admin.from('booking_messages').select('kind').eq('appointment_id', kenji);
  expect(data).toEqual([{ kind: 'reminder' }]);
});

test('the front desk moves a booking to another time and person; a taken time is refused; the customer is told', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const leoLogin = await createStaff(owner, 'staff', { name: 'Leo E2E' });
  const rajLogin = await createStaff(owner, 'staff', { name: 'Raj E2E' });
  const leo = await employeeOf(leoLogin.memberId);
  const raj = await employeeOf(rajLogin.memberId);
  const kenji = await book(owner, {
    service: svc.name, days: 2, time: '12:00', employeeId: leo,
    customerId: await newCustomer(owner, 'Kenji Sato', '+971 50 111 2233'),
  });
  await book(owner, { service: svc.name, days: 2, time: '14:00', employeeId: raj, guest: 'Taken Guest' });
  await catchOpens(page);
  await ownerOn(page, mode, owner.email, owner.password);

  await openBooking(page, 'Kenji Sato');
  await id(page, 'action-move').click();
  await expect(id(page, 'move-pick')).toContainText('Leo E2E');
  await id(page, 'move-staff-Raj E2E').click();
  await id(page, `date-${dateIn('Asia/Dubai', 2)}`).click();
  // Raj is busy at 14:00: not offered.
  await expect(id(page, 'slot-14:00')).toHaveAttribute('aria-disabled', 'true');
  await id(page, 'slot-15:00').click();
  await id(page, 'move-next').click();
  await expect(id(page, 'move-confirm')).toContainText('(Leo E2E)');
  await expect(id(page, 'move-confirm')).toContainText('3:00 PM (Raj E2E)');
  // Someone else books Raj at 15:00 before "Yes": refused, the booking stays where it was.
  await book(owner, { service: svc.name, days: 2, time: '15:00', employeeId: raj, guest: 'Quicker Guest' });
  await id(page, 'move-yes').click();
  await expect(text(page, 'That time was just booked. Pick another slot.')).toBeVisible();
  expect(clock((await appointment(kenji)).scheduled_at)).toBe('12:00');
  await id(page, 'move-back').click();
  await expect(id(page, 'slot-15:00')).toHaveAttribute('aria-disabled', 'true');
  await id(page, 'slot-16:00').click();
  await id(page, 'move-next').click();
  await id(page, 'move-yes').click();
  await expect(id(page, 'move-done')).toContainText('Moved Kenji Sato to');
  await snap(page, 'move-done', mode);

  const moved = await appointment(kenji);
  expect(clock(moved.scheduled_at)).toBe('16:00');
  expect(moved.employee_id).toBe(raj);
  const { data: audit } = await admin.from('audit_log').select('summary').eq('entity_id', kenji).like('summary', 'Moved %');
  expect(audit!.map((a) => a.summary)).toEqual([
    expect.stringMatching(new RegExp(`^Moved Kenji Sato from \\w{3} \\d{1,2} \\w{3} \\d{4} 12:00 \\(Leo E2E\\) to \\w{3} \\d{1,2} \\w{3} \\d{4} 16:00 \\(Raj E2E\\) by ${owner.name}$`)),
  ]);
  // Both people are told: Leo that it moved to someone else, Raj of a new booking.
  const { data: alerts } = await admin.from('notifications').select('type, member_id, body').eq('entity_id', kenji);
  expect(alerts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: 'booking_moved', member_id: leoLogin.memberId, body: expect.stringContaining('now with someone else') }),
      expect.objectContaining({ type: 'new_booking', member_id: rajLogin.memberId }),
    ]),
  );

  // Tell The Customer On WhatsApp.
  await expect(id(page, 'booking-send-whatsapp')).toHaveText(/Tell The Customer On WhatsApp/);
  await id(page, 'booking-send-whatsapp').click();
  const { message } = await lastWhatsApp(page);
  expect(message).toContain('has changed.');
  expect(message).toMatch(/· 4:00 PM/);
  expect(message).toContain('With: Raj E2E');
});

test('a stylist moves their own booking to another time, not to someone else, and cannot move others', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const me = await createStaff(owner, 'staff', { name: svc.staff });
  const mine = await employeeOf(me.memberId);
  const other = await employeeOf((await createStaff(owner, 'staff', { name: 'Raj E2E' })).memberId);
  const own = await book(owner, { service: svc.name, days: 2, time: '12:00', employeeId: mine, guest: 'Own Guest' });
  await book(owner, { service: svc.name, days: 2, time: '12:00', employeeId: other, guest: 'Other Guest' });
  await staffOn(page, mode, owner.code, me.username, me.password);

  await openBooking(page, 'Own Guest');
  await id(page, 'action-move').click();
  await expect(idStarts(page, 'move-staff-')).toHaveCount(0);
  await id(page, `date-${dateIn('Asia/Dubai', 3)}`).click();
  await id(page, 'slot-10:00').click();
  await id(page, 'move-next').click();
  await id(page, 'move-yes').click();
  await expect(id(page, 'move-done')).toBeVisible();
  // A stylist does not see the customer's number, so no WhatsApp.
  await expect(id(page, 'booking-send-whatsapp')).toHaveCount(0);
  const moved = await appointment(own);
  expect(clock(moved.scheduled_at)).toBe('10:00');
  expect(moved.business_date).toBe(dateIn('Asia/Dubai', 3));
  expect(moved.employee_id).toBe(mine);
  // Someone else's booking cannot be moved, even through the database.
  const { data: others } = await admin.from('appointments').select('id').eq('customer_name', 'Other Guest').single();
  const stylist = await userClient(staffEmail(owner.code, me.username), me.password);
  const { error } = await stylist.rpc('move_appointment', {
    p_id: others!.id,
    p_at: new Date(`${dateIn('Asia/Dubai', 4)}T10:00:00+04:00`).toISOString(),
  });
  expect(error?.message).toBe('not_allowed');
});

test('Queue calendar: the salon type picks the first view, the choice stays; tap a free time to book, a booking to open it', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const staff = await createStaff(owner, 'staff', { name: svc.staff });
  const emp = await employeeOf(staff.memberId);
  const visit = await book(owner, { service: svc.name, days: 1, time: '12:00', employeeId: emp, guest: 'Calendar Guest' });
  await ownerOn(page, mode, owner.email, owner.password);

  // Women's salons open on the Calendar, men's on the List.
  await id(page, 'tab-queue').click();
  if (mode === 'ladies') await expect(id(page, 'queue-calendar')).toBeVisible();
  else await expect(id(page, 'queue-view-list')).toHaveAttribute('aria-selected', 'true');
  await queueView(page, 'calendar');
  await page.reload();
  await expect(id(page, 'queue-calendar')).toBeVisible();

  // Tomorrow: the booking as a block with the customer, the service and the time.
  await id(page, 'calendar-next-day').click();
  await expect(shownPerson(page)).toContainText(svc.staff);
  await expect(id(page, `cal-block-${visit}`)).toContainText('Calendar Guest');
  await expect(id(page, `cal-block-${visit}`)).toContainText(svc.name);
  await snap(page, 'queue-calendar-phone', mode);
  await id(page, `cal-block-${visit}`).click();
  await expect(id(page, 'action-move')).toBeVisible();
  // Escape closes the sheet (pressed again if the sheet was still opening).
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(id(page, 'action-move')).toHaveCount(0, { timeout: 1_000 });
  }).toPass();

  // An empty time: a new appointment with that person and time filled in.
  await id(page, `cal-slot-${emp}-15:00`).click();
  await expect(page).toHaveURL(/\/appointment\/new\?/);
  await expect(id(page, `staff-${svc.staff}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(id(page, `date-${dateIn('Asia/Dubai', 1)}`)).toHaveAttribute('aria-pressed', 'true');
  await id(page, `pick-service-${svc.name}`).click();
  await expect(id(page, 'slot-15:00')).toHaveAttribute('aria-pressed', 'true');
});

test('on a computer a booking is dragged to another time and person, with the same check', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const leo = await employeeOf((await createStaff(owner, 'staff', { name: 'Leo E2E' })).memberId);
  const raj = await employeeOf((await createStaff(owner, 'staff', { name: 'Raj E2E' })).memberId);
  const visit = await book(owner, { service: svc.name, days: 1, time: '12:00', employeeId: leo, guest: 'Drag Guest' });
  await ownerOn(page, mode, owner.email, owner.password);
  // Signed in on a phone, then the computer's screen.
  await page.setViewportSize({ width: 1280, height: 900 });
  await id(page, 'nav-queue').click();
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  await expect(text(page, 'Drag a booking to another time or person to move it.')).toBeVisible();
  const block = id(page, `cal-block-${visit}`);
  await expect(block).toBeVisible();
  await snap(page, 'queue-calendar-desktop', mode);

  // Two half hours down, one column across (to Raj).
  const from = (await block.boundingBox())!;
  const leoCol = (await id(page, `cal-col-${leo}`).boundingBox())!;
  const rajCol = (await id(page, `cal-col-${raj}`).boundingBox())!;
  const x = from.x + from.width / 2;
  const y = from.y + 10;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + ((rajCol.x - leoCol.x) * i) / 10, y + (120 * i) / 10);
  await page.mouse.up();
  await expect(id(page, 'move-confirm')).toContainText('1:00 PM (Raj E2E)');
  await id(page, 'move-yes').click();
  await expect(id(page, 'move-done')).toBeVisible();
  const moved = await appointment(visit);
  expect(clock(moved.scheduled_at)).toBe('13:00');
  expect(moved.employee_id).toBe(raj);
});

test('Arabic: the time column and the people run right to left', async ({ page, mode }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const leo = await employeeOf((await createStaff(owner, 'staff', { name: 'Leo E2E' })).memberId);
  await createStaff(owner, 'staff', { name: 'Raj E2E' });
  const visit = await book(owner, { service: svc.name, days: 1, time: '12:00', employeeId: leo, guest: 'Layla Guest' });
  await ownerOn(page, mode, owner.email, owner.password);
  // Signed in on a phone, then the computer's screen.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/more');
  await id(page, 'more-language').click();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  await expect(id(page, `cal-block-${visit}`)).toContainText('Layla Guest');
  // The times on the right, the first person next to them, the next one further left.
  const times = (await id(page, 'cal-times').boundingBox())!;
  const columns = await idStarts(page, 'cal-col-').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
  expect(columns.length).toBe(2);
  expect(times.x).toBeGreaterThan(columns[0]!);
  expect(columns[0]!).toBeGreaterThan(columns[1]!);
  // Times in Arabic's words, as Home writes them (the browser runs a 12-hour clock): "12:00 م", never "12:00 PM".
  await expect(id(page, `cal-block-${visit}`)).toContainText('12:00 م');
  await expect(id(page, 'cal-times')).not.toContainText('AM');
  await expect(id(page, 'cal-times')).not.toContainText('PM');
  await snap(page, 'queue-calendar-arabic', mode);
});

test('the customer changes the time from their link, before the cut-off only; the salon is told', async ({ page, mode, device }) => {
  const svc = SERVICE[mode];
  const owner = await createOwner(mode);
  const emp = await employeeOf((await createStaff(owner, 'staff', { name: svc.staff })).memberId);
  const visit = await book(owner, {
    service: svc.name, days: 2, time: '12:00', employeeId: emp,
    customerId: await newCustomer(owner, 'Kenji Sato', '+971 50 111 2233'),
  });
  await book(owner, { service: svc.name, days: 3, time: '16:00', employeeId: emp, guest: 'Taken Guest' });
  const { booking_token: token } = await appointment(visit);

  const visitor = await device();
  await visitor.goto(`/booking/${token}`);
  await expect(id(visitor, 'my-booking-when')).toContainText('12:00 PM');
  await id(visitor, 'booking-change-time').click();
  await id(visitor, `booking-day-${dateIn('Asia/Dubai', 3)}`).click();
  // The same person is busy at 16:00: not offered.
  await expect(id(visitor, 'booking-time-15:00')).toBeVisible();
  await expect(id(visitor, 'booking-time-16:00')).toHaveCount(0);
  await snap(visitor, 'customer-change-time', mode);
  // An even grid like the staff Move sheet (Arafath, 16 Dec 2026): every time the same width, the last row too, also on
  // a 320 px phone.
  for (const width of [390, 320]) {
    await visitor.setViewportSize({ width, height: 800 });
    await expect
      .poll(async () => new Set(await visitor.locator('[data-testid^="booking-time-"]').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)))).size)
      .toBe(1);
  }
  await id(visitor, 'booking-time-15:00').click();
  await id(visitor, 'change-confirm').click();
  await expect(id(visitor, 'booking-changed')).toContainText('Your booking is now');
  await expect(id(visitor, 'my-booking-when')).toContainText('3:00 PM');
  const moved = await appointment(visit);
  expect(clock(moved.scheduled_at)).toBe('15:00');
  expect(moved.employee_id).toBe(emp);

  await ownerOn(page, mode, owner.email, owner.password);
  await page.goto('/notifications');
  await expect(text(page, 'Moved by the customer online')).toBeVisible();

  // After the cut-off (a week before, here): no Change Time; call the salon.
  const { data: branch } = await admin.from('branches').select('settings').eq('id', owner.branchId).single();
  await admin.from('branches').update({ settings: { ...(branch!.settings as object), cancel_cutoff_hours: 168 } }).eq('id', owner.branchId);
  await visitor.reload();
  await expect(id(visitor, 'my-booking')).toBeVisible();
  await expect(id(visitor, 'booking-change-time')).toHaveCount(0);
  await expect(id(visitor, 'booking-too-late')).toHaveText('To change or cancel less than 168 hours before, call the salon.');
});

test("messages use the salon's own time zone, and an Arabic customer gets Arabic with each link alone on its line", async ({ page, mode }) => {
  const svc = SERVICE[mode];
  // Kuwait is an hour behind the browser (Dubai).
  const owner = await createOwner(mode, { country: KUWAIT });
  const visit = await book(owner, {
    service: svc.name, days: 2, time: '12:00', tz: 'Asia/Kuwait', offset: '+03:00',
    customerId: await newCustomer(owner, 'Kenji Sato', '+965 5011 2233', 'ar'),
  });
  await catchOpens(page);
  await ownerOn(page, mode, owner.email, owner.password);
  await openBooking(page, 'Kenji Sato');
  await id(page, 'booking-send-whatsapp').click();
  const { to, message } = await lastWhatsApp(page);
  expect(to).toBe('96550112233');
  // 12:00 in Kuwait (the browser, in Dubai, would say 1:00).
  expect(message).toMatch(/(?<![\d:])12:00/);
  expect(message).not.toMatch(/(?<![\d:])1:00/);
  expect(message).toMatch(/[؀-ۿ]/);
  // Each link alone on its own line, with no direction marks; the salon's own text keeps them.
  const links = message.split('\n').filter((line) => line.includes('https://'));
  expect(links.length).toBe(2);
  for (const line of links) expect(line).toMatch(/^https:\/\/\S+$/);
  expect(message).toContain(`/booking/${(await appointment(visit)).booking_token}`);
  expect(message).toMatch(/⁨[^⁩]*Kenji Sato[^⁩]*⁩/);
  // WhatsApp opens first, then the message is noted.
  await expect.poll(async () => (await admin.from('booking_messages').select('language').eq('appointment_id', visit)).data).toEqual([{ language: 'ar' }]);
});
