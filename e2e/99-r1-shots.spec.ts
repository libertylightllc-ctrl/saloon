/**
 * Review screenshots for bookings release 1 (not a test: runs only with E2E_SHOTS=1, in the screenshots job of a
 * throwaway CI branch). Every feature in the 7 languages at 390 px, 320 px and on a computer, on a test database
 * with made-up people. Pictures go to e2e-results/r1/<mode>/<feature>/<lang>-<size>.jpg; the WhatsApp messages to
 * e2e-results/r1/<mode>/messages-<lang>.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, employeeOf, type Owner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn, queueView, staffOn } from './support/ui';

test.skip(!process.env.E2E_SHOTS, 'review screenshots only');
test.describe.configure({ timeout: 3_000_000 });

const LANGS = ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt'] as const;
type Lang = (typeof LANGS)[number];
const SIZES = [
  { name: '390', width: 390, height: 844 },
  { name: '320', width: 320, height: 640 },
  { name: 'desktop', width: 1280, height: 820 },
] as const;
type Size = (typeof SIZES)[number];
const OUT = 'e2e-results/r1';
const TZ = 'Asia/Dubai';

const dateIn = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + days * 86_400_000));
const at = (days: number, time: string) => new Date(`${dateIn(days)}T${time}:00+04:00`).toISOString();
const weekday = (days: number) => new Date(`${dateIn(days)}T12:00:00Z`).getUTCDay();

interface Salon {
  owner: Owner;
  people: { name: string; emp: string; username: string; password: string }[];
  customers: Record<string, string>;
  services: string[];
  roomService: string | null;
  rooms: string[];
  tomorrow: Record<string, string>;
  tokenLater: string;
  tokenSoon: string;
}

async function seed(mode: 'gents' | 'ladies', lang: Lang): Promise<Salon> {
  const ladies = mode === 'ladies';
  const name = ladies ? 'Jumeirah Ladies Salon & Spa' : 'Al Barsha Gents';
  const owner = await createOwner(mode, { businessName: name });
  await admin
    .from('branches')
    .update({ name, address: ladies ? 'Jumeirah Beach Road, Dubai' : 'Al Barsha 1, Dubai' })
    .eq('id', owner.branchId);
  const staffNames = ladies ? ['Aisha Rahman', 'Maria Lopez', 'Sana Iqbal'] : ['Rafiq Ali', 'Omar Khan', 'Leo Santos'];
  const people = [];
  for (const n of staffNames) {
    const login = await createStaff(owner, 'staff', { name: n });
    people.push({ name: n, emp: await employeeOf(login.memberId), username: login.username, password: login.password });
  }
  // Shifts: the first two work every day (10–19, 12–21); the third has tomorrow off.
  const rows = [];
  for (let d = 0; d < 7; d++) {
    rows.push({ business_id: owner.businessId, employee_id: people[0]!.emp, weekday: d, start_time: '10:00', end_time: '19:00' });
    rows.push({ business_id: owner.businessId, employee_id: people[1]!.emp, weekday: d, start_time: '12:00', end_time: '21:00' });
    if (d !== weekday(1)) rows.push({ business_id: owner.businessId, employee_id: people[2]!.emp, weekday: d, start_time: '09:00', end_time: '17:00' });
  }
  const { error: rosterError } = await admin.from('rosters').insert(rows);
  if (rosterError) throw rosterError;

  const customers: Record<string, string> = {};
  for (const [n, phone] of [
    ['Layla Haddad', '+971 50 123 4567'],
    ['Kenji Sato', '+971 55 765 4321'],
    ['Priya Nair', '+971 52 234 5678'],
    ['Nadia Karim', null],
    ['Fatima Zahra', '+971 56 345 6789'],
    ['Sofia Rossi', '+971 50 987 6543'],
  ] as const) {
    const { data, error } = await admin
      .from('customers')
      .insert({ business_id: owner.businessId, name: n, phone, language: lang })
      .select('id')
      .single();
    if (error) throw error;
    customers[n] = data.id as string;
  }
  const { data: svc } = await admin
    .from('services')
    .select('id, name, requires_room, duration_min')
    .eq('business_id', owner.businessId)
    .eq('status', 'active')
    .order('name');
  const plain = (svc ?? []).filter((s) => !s.requires_room && (s.duration_min ?? 0) >= 15);
  if (plain.length === 0) throw new Error('no services to book');
  const roomService = (svc ?? []).find((s) => s.requires_room)?.id ?? null;
  const { data: roomRows } = await admin.from('rooms').select('id').eq('branch_id', owner.branchId).eq('active', true).order('name');
  const rooms = (roomRows ?? []).map((r) => r.id as string);
  const { error: noteError } = await owner.client.rpc('set_reminder_note', {
    p_branch: owner.branchId,
    p_note: ladies ? 'Free parking behind the building. Please arrive 5 minutes early.' : 'Free parking behind the building.',
  });
  if (noteError) throw noteError;

  const book = async (p: { customer?: string; guest?: string; emp: string | null; days: number; time: string; services: string[]; room?: string | null }) => {
    const { data, error } = await owner.client.rpc('create_appointment', {
      p: {
        branch_id: owner.branchId,
        kind: 'booking',
        customer_id: p.customer ? customers[p.customer] : null,
        guest_name: p.customer ? null : (p.guest ?? null),
        service_ids: p.services,
        employee_id: p.emp,
        room_id: p.room ?? null,
        scheduled_at: at(p.days, p.time),
      },
    });
    if (error) throw new Error(`${p.customer ?? p.guest} ${p.time}: ${error.message}`);
    return data as string;
  };
  const all = plain.map((x) => x.id as string);
  const s = [0, 1, 2, 3].map((i) => all[i % all.length]!);
  const [a, m] = [people[0]!.emp, people[1]!.emp];
  const tomorrow: Record<string, string> = {
    'Layla Haddad': await book({ customer: 'Layla Haddad', emp: a, days: 1, time: '10:00', services: [s[0]!, s[1]!] }),
    'Kenji Sato': await book({ customer: 'Kenji Sato', emp: a, days: 1, time: '13:00', services: [s[2]!] }),
    'Priya Nair': await book({ customer: 'Priya Nair', emp: m, days: 1, time: '12:30', services: [s[3] ?? s[0]!] }),
    'Nadia Karim': await book({ customer: 'Nadia Karim', emp: m, days: 1, time: '15:00', services: [s[1]!] }),
    'Fatima Zahra': await book({ customer: 'Fatima Zahra', emp: null, days: 1, time: '16:00', services: [s[0]!] }),
    'Walk-in guest': await book({ guest: 'Hana', emp: m, days: 1, time: '18:00', services: [s[2]!] }),
  };
  if (roomService && rooms.length) {
    tomorrow['Room'] = await book({ customer: 'Sofia Rossi', emp: a, days: 1, time: '15:30', services: [roomService], room: rooms[0]! });
  }
  // The reminder for Kenji went out this morning, by the owner.
  const { error: sentError } = await owner.client.rpc('log_booking_message', { p_id: tomorrow['Kenji Sato']!, p_kind: 'reminder', p_language: lang });
  if (sentError) throw sentError;
  // The customer's own page: one well ahead (Change Time); tomorrow's is too close once the window is 48 hours.
  const later = await book({ customer: 'Sofia Rossi', emp: a, days: 3, time: '11:00', services: [s[0]!] });
  const token = async (appt: string) =>
    ((await admin.from('appointments').select('booking_token').eq('id', appt).single()).data!.booking_token as string);
  return {
    owner, people, customers, services: s, roomService, rooms, tomorrow,
    tokenLater: await token(later), tokenSoon: await token(tomorrow['Layla Haddad']!),
  };
}

async function cutoff(branchId: string, hours: number) {
  const { data } = await admin.from('branches').select('settings').eq('id', branchId).single();
  const { error } = await admin
    .from('branches')
    .update({ settings: { ...((data?.settings as Record<string, unknown>) ?? {}), cancel_cutoff_hours: hours } })
    .eq('id', branchId);
  if (error) throw error;
}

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
async function lastMessage(page: Page): Promise<string> {
  await expect.poll(() => page.evaluate(() => (window as Window & { __opened?: string[] }).__opened?.length ?? 0)).toBeGreaterThan(0);
  const url = await page.evaluate(() => (window as Window & { __opened?: string[] }).__opened!.at(-1)!);
  return decodeURIComponent(url.replace(/^https:\/\/wa\.me\/\d*\?text=/, ''));
}

async function setLanguage(page: Page, lang: Lang) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${lang}`)).catch(() => undefined);
}

async function shot(page: Page, mode: string, feature: string, lang: Lang, size: Size) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await expect(page.locator('[role="progressbar"]')).toHaveCount(0, { timeout: 15_000 }).catch(() => undefined);
  await page.waitForTimeout(500);
  const dir = `${OUT}/${mode}/${feature}`;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: `${dir}/${lang}-${size.name}.jpg`, type: 'jpeg', quality: 70 });
}

async function closeSheet(page: Page) {
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"], [aria-modal="true"]')).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 10_000 }).catch(() => undefined);
}

/** On a phone the calendar shows one person at a time: step along until the booking's column is showing. */
async function showBlock(page: Page, appointmentId: string) {
  const block = id(page, `cal-block-${appointmentId}`);
  const next = id(page, 'calendar-next-person');
  const prev = id(page, 'calendar-prev-person');
  await page.waitForLoadState('networkidle').catch(() => undefined);
  // Step along one person at a time; at the last one, back to the first (the day may still have been loading).
  await expect(async () => {
    if (await block.isVisible()) return;
    if ((await next.isVisible()) && (await next.isEnabled())) {
      await next.click();
    } else {
      for (let i = 0; i < 8 && (await prev.isVisible()) && (await prev.isEnabled()); i++) await prev.click();
    }
    await page.waitForTimeout(250);
    await expect(block).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  return block;
}

async function nextPerson(page: Page) {
  const next = id(page, 'calendar-next-person');
  if ((await next.isVisible()) && (await next.isEnabled())) await next.click();
}

async function calendarTomorrow(page: Page) {
  await page.goto('/queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
}

for (const lang of LANGS) {
  test(`release 1 screenshots in ${lang}`, async ({ page, mode, device }) => {
    const salon = await seed(mode, lang);
    const { owner } = salon;
    const messages: Record<string, string> = {};
    await catchOpens(page);
    await ownerOn(page, mode, owner.email, owner.password);
    await setLanguage(page, lang);
    for (const size of SIZES) {
      const wide = size.name === 'desktop';
      if (mode === 'gents' && size.name === '320') continue;
      await page.setViewportSize({ width: size.width, height: size.height });

      // Home → Tomorrow's Bookings.
      await page.goto('/');
      const card = id(page, 'home-tomorrow');
      await expect(card).toBeVisible();
      await card.scrollIntoViewIfNeeded();
      await shot(page, mode, 'home-tomorrow', lang, size);
      if (size.name === '390') {
        await id(page, `tomorrow-send-${salon.tomorrow['Layla Haddad']}`).click();
        messages.reminder = await lastMessage(page);
        await expect(id(page, `tomorrow-sent-${salon.tomorrow['Layla Haddad']}`)).toBeVisible();
        await card.scrollIntoViewIfNeeded();
        await shot(page, mode, 'home-tomorrow-sent', lang, size);
      }

      // Queue: the first view for this salon type (nothing remembered yet), the list on "This Week", then the calendar.
      await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('queue-view:')).forEach((k) => localStorage.removeItem(k)));
      await page.goto('/queue');
      await expect(id(page, 'queue-view-list')).toBeVisible();
      if (mode === 'ladies') await expect(id(page, 'queue-calendar')).toBeVisible();
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await shot(page, mode, 'queue-first-view', lang, size);
      // "Tomorrow · 4:00 PM", "Fri 18 Dec · 3:30 PM": a booking on another day says its day (never "in 1110 min").
      await queueView(page, 'list');
      await id(page, 'queue-day-week').click();
      await expect(idStarts(page, 'queue-row-').first()).toBeVisible();
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await shot(page, mode, 'queue-list-week', lang, size);
      await calendarTomorrow(page);
      await showBlock(page, salon.tomorrow['Kenji Sato']!);
      await shot(page, mode, 'calendar', lang, size);
      if (mode === 'gents') continue;
      if (!wide) {
        await nextPerson(page);
        await shot(page, mode, 'calendar-person-2', lang, size);
        await nextPerson(page);
        await shot(page, mode, 'calendar-person-3', lang, size);
      } else if (salon.rooms.length) {
        await id(page, 'calendar-view-rooms').click();
        await shot(page, mode, 'calendar-rooms', lang, size);
        await id(page, 'calendar-view-staff').click();
      }

      // A booking's details: Send On WhatsApp, who sent the last one, Move.
      await calendarTomorrow(page);
      await (await showBlock(page, salon.tomorrow['Kenji Sato']!)).click();
      await expect(id(page, 'action-move')).toBeVisible();
      await shot(page, mode, 'booking-details', lang, size);
      await closeSheet(page);
      await calendarTomorrow(page);
      await (await showBlock(page, salon.tomorrow['Nadia Karim']!)).click();
      await expect(id(page, 'booking-no-phone')).toBeVisible();
      await shot(page, mode, 'no-phone', lang, size);
      await closeSheet(page);

      // Computer: dragging a booking.
      if (wide) {
        await calendarTomorrow(page);
        const block = await showBlock(page, salon.tomorrow['Priya Nair']!);
        await block.scrollIntoViewIfNeeded();
        const box = (await block.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + 8);
        await page.mouse.down();
        for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2, box.y + 8 + i * 11);
        await shot(page, mode, 'drag', lang, size);
        await page.mouse.up();
        await expect(id(page, 'move-confirm')).toBeVisible();
        await shot(page, mode, 'drag-confirm', lang, size);
        await id(page, 'move-back').click();
      }

      // Move: pick, confirm, done, tell the customer.
      const moving = await owner.client.rpc('create_appointment', {
        p: {
          branch_id: owner.branchId, kind: 'booking', customer_id: salon.customers['Sofia Rossi'], service_ids: [salon.services[0]!],
          employee_id: salon.people[0]!.emp, scheduled_at: at(2, '11:00'),
        },
      });
      if (moving.error) throw moving.error;
      await page.goto('/queue');
      await queueView(page, 'list');
      await id(page, 'queue-day-week').click();
      // A phone opens the booking's menu; a computer shows it beside the list.
      if (wide) {
        await id(page, `queue-row-${moving.data as string}`).click();
        await id(page, 'visit-move').click();
      } else {
        await id(page, `queue-more-${moving.data as string}`).click();
        await id(page, 'action-move').click();
      }
      await id(page, `move-staff-${salon.people[1]!.name}`).click();
      const to = `${14 + SIZES.indexOf(size)}:00`;
      await id(page, `slot-${to}`).click();
      await shot(page, mode, 'move-pick', lang, size);
      await id(page, 'move-next').click();
      await shot(page, mode, 'move-confirm', lang, size);
      await id(page, 'move-yes').click();
      await expect(id(page, 'move-done')).toBeVisible();
      await shot(page, mode, 'move-done', lang, size);
      if (size.name === '390') {
        await id(page, 'booking-send-whatsapp').click();
        messages.changed = await lastMessage(page);
      }
      await closeSheet(page);

      // After saving a booking: Booking Saved.
      const slot = `${10 + SIZES.indexOf(size)}:30`;
      await page.goto(`/appointment/new?kind=booking&date=${dateIn(6)}&time=${slot}`);
      await id(page, 'customer-search').fill('Layla');
      await id(page, 'customer-result-Layla Haddad').click();
      await id(page, `pick-service-${(await admin.from('services').select('name').eq('id', salon.services[0]!).single()).data!.name}`).click();
      await expect(id(page, `slot-${slot}`)).toHaveAttribute('aria-pressed', 'true');
      await id(page, 'appointment-submit').click();
      await expect(id(page, 'booking-saved')).toBeVisible();
      await shot(page, mode, 'booking-saved', lang, size);
      if (size.name === '390') {
        await id(page, 'booking-send-whatsapp').click();
        messages.confirmed = await lastMessage(page);
        await expect(id(page, 'booking-sent')).toBeVisible();
        await shot(page, mode, 'booking-saved-sent', lang, size);
      }
      await id(page, 'booking-saved-done').click();

      // Branch Settings → Reminder Note.
      await page.goto('/settings/branch');
      const note = id(page, 'branch-reminder-note');
      await note.scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 120);
      await shot(page, mode, 'reminder-note', lang, size);
    }
    mkdirSync(`${OUT}/${mode}`, { recursive: true });
    writeFileSync(`${OUT}/${mode}/messages-${lang}.json`, JSON.stringify(messages, null, 2));
    if (mode === 'gents') return;

    // The customer's own page, on their phone: Change Time beside Cancel; too late to change.
    const visitor = await device();
    await visitor.goto(`/booking/${salon.tokenLater}`);
    await setLanguage(visitor, lang);
    for (const size of SIZES) {
      await visitor.setViewportSize({ width: size.width, height: size.height });
      await visitor.goto(`/booking/${salon.tokenLater}`);
      await expect(id(visitor, 'booking-change-time')).toBeVisible();
      await shot(visitor, mode, 'customer-booking', lang, size);
      await id(visitor, 'booking-change-time').click();
      await id(visitor, `booking-day-${dateIn(4)}`).click();
      await id(visitor, 'booking-time-15:00').click();
      await id(visitor, 'change-time').scrollIntoViewIfNeeded();
      await shot(visitor, mode, 'customer-change-time', lang, size);
    }
    // And once, the time changed.
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.goto(`/booking/${salon.tokenLater}`);
    await id(visitor, 'booking-change-time').click();
    await id(visitor, `booking-day-${dateIn(4)}`).click();
    await id(visitor, 'booking-time-15:00').click();
    await id(visitor, 'change-confirm').click();
    await expect(id(visitor, 'booking-changed')).toBeVisible();
    await shot(visitor, mode, 'customer-changed', lang, SIZES[0]);
    // Too late to change: the salon's window is 48 hours and the booking is tomorrow.
    await cutoff(owner.branchId, 48);
    for (const size of SIZES) {
      await visitor.setViewportSize({ width: size.width, height: size.height });
      await visitor.goto(`/booking/${salon.tokenSoon}`);
      await expect(id(visitor, 'booking-too-late')).toBeVisible();
      await id(visitor, 'booking-too-late').scrollIntoViewIfNeeded();
      await shot(visitor, mode, 'customer-too-late', lang, size);
    }

    // A stylist's calendar: their own column in full, others as Busy.
    const stylist = await device();
    const me = salon.people[0]!;
    await staffOn(stylist, mode, owner.code, me.username, me.password);
    await setLanguage(stylist, lang);
    for (const size of [SIZES[0], SIZES[2]] as const) {
      await stylist.setViewportSize({ width: size.width, height: size.height });
      await calendarTomorrow(stylist);
      await expect(idStarts(stylist, 'cal-block-').first()).toBeVisible();
      await shot(stylist, mode, 'calendar-stylist', lang, size);
      if (size.name === '390') {
        await nextPerson(stylist);
        await shot(stylist, mode, 'calendar-stylist-others', lang, size);
      }
    }
  });
}
