/**
 * The calendar reads like a table (owner, 28 Dec 2026): clear lines, bands, names and times that stay, bookings with the name
 * and the start also in 15 minutes, and it opens where the work is. With E2E_SHOTS=1 it keeps pictures for review.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { id, idStarts, ownerOn, queueView, tab } from './support/ui';

test.use({ viewport: { width: 390, height: 844 } });

async function shot(page: Page, name: string) {
  if (process.env.E2E_SHOTS !== '1') return;
  await page.mouse.move(0, 0);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `e2e-results/shots/cal-${name}.png` });
}

/** Four people with shifts (one off), a room where the salon has them, and ten made-up bookings on each of two days. */
async function busy(s: Salon7, today: number) {
  const { businessId, branchId } = s.owner;
  const more = ok(await admin.from('employees').insert(['Mariam', 'Yousef'].map((full_name) => ({ business_id: businessId, branch_id: branchId, full_name, role_title: 'staff' }))).select('id, full_name'))!;
  const mariam = more.find((m) => m.full_name === 'Mariam')!.id as string;
  const yousef = more.find((m) => m.full_name === 'Yousef')!.id as string;
  const dayOf = (days: number) => new Date(`${dubaiDate(days)}T12:00:00Z`).getUTCDay();
  const shift = (employee_id: string, weekday: number, start_time: string, end_time: string) => ({ business_id: businessId, employee_id, weekday, start_time, end_time });
  ok(
    await admin
      .from('rosters')
      .insert([0, 1].flatMap((d) => [shift(s.adamId, dayOf(d), '10:00', '20:00'), shift(s.saraId, dayOf(d), '09:00', '22:00'), shift(mariam, dayOf(d), '12:00', '22:00')]).concat(shift(yousef, (dayOf(1) + 2) % 7, '10:00', '18:00')))
      .select('employee_id'),
  );
  const rooms = ok(await admin.from('rooms').select('id').eq('branch_id', branchId).order('name').limit(2)) ?? [];
  const at = (day: number, minute: number, duration_min: number, employee_id: string | null, customer_name: string, status = 'booked', room = -1) => ({
    business_id: businessId, branch_id: branchId, customer_name, employee_id, status, source: 'phone', duration_min, business_date: dubaiDate(day), room_id: rooms[room]?.id ?? null,
    scheduled_at: `${dubaiDate(day)}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00+04:00`,
  });
  const rows = (day: number, h: number) => [
    at(day, h * 60, 60, s.adamId, 'Rana Booker', 'completed', 0),
    at(day, h * 60 + 60, 15, s.adamId, 'Omar Naser', 'booked', 1),
    at(day, h * 60 + 75, 15, s.adamId, 'Hind Saleh', 'booked', 0),
    at(day, h * 60 + 90, 30, s.adamId, 'Maha Rahman', 'waiting', 0),
    at(day, h * 60 + 150, 90, s.adamId, 'Alexandra Montgomery', 'booked', 1),
    at(day, h * 60, 45, s.saraId, 'Lina Haddad', 'in_progress', 1),
    at(day, h * 60 + 60, 60, s.saraId, 'Maya Saleh', 'booked', 0),
    at(day, h * 60 + 60, 60, s.saraId, 'Salma Khan'),
    at(day, h * 60 + 30, 60, mariam, 'Noura Ali', 'booked', 1),
    at(day, h * 60 + 60, 45, null, 'Dana Omar'),
  ];
  const made = ok(await admin.from('appointments').insert([...rows(1, 14), ...rows(0, today)]).select('id, customer_name, business_date'))!;
  const service = ok(await admin.from('appointment_services').insert(made.map((a) => ({ appointment_id: a.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }))).select('appointment_id'));
  expect(service).toHaveLength(20);
  return { made, mariam, yousef };
}

const size = (page: Page, testId: string, words: string) =>
  id(page, testId).getByText(words, { exact: true }).evaluate((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), weight: Number(getComputedStyle(e).fontWeight) || getComputedStyle(e).fontFamily }));

for (const lang of ['en', 'ar', 'ur'] as const) {
  test(`the calendar reads like a table: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(300_000);
    const s = await salon7(mode);
    // Today at the hour it is now, so that the red line crosses the bookings.
    const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', hour12: false })) % 24;
    const { made } = await busy(s, Math.min(18, Math.max(10, hour)));
    const short = made.find((a) => a.customer_name === 'Omar Naser' && a.business_date === dubaiDate(1))!.id as string;
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.goto('/');
    await tab(page, 'queue');
    await queueView(page, 'calendar');
    await expect(id(page, 'calendar-scroll')).toBeVisible({ timeout: 30_000 });
    await shot(page, `${mode}-${lang}-390-today`);
    await id(page, 'calendar-next-day').click();
    // "Any" has a booking: it stands first, and the phone opens there.
    await expect(idStarts(page, 'calendar-who-').first()).toHaveAttribute('data-testid', 'calendar-who-any', { timeout: 15_000 });
    await expect(id(page, 'queue-calendar').getByText('Dana Omar')).toBeInViewport();
    await id(page, `calendar-who-${s.adamId}`).click();
    await expect(id(page, `cal-block-${short}`)).toBeVisible();
    await id(page, `cal-block-${short}`).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await shot(page, `${mode}-${lang}-390`);

    // 15 minutes: the whole name, bold and 14 or more, and the start at 12 or more, inside the block.
    const block = (await id(page, `cal-block-${short}`).boundingBox())!;
    const name = await size(page, `cal-block-${short}`, 'Omar Naser');
    expect(name.px).toBeGreaterThanOrEqual(14);
    await expect(id(page, `cal-block-${short}`)).toContainText(/15[:.]00|3:00|٣:٠٠/);
    const parts = await id(page, `cal-block-${short}`).locator('[dir]').evaluateAll((els) => els.map((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom, cut: e.scrollWidth > e.clientWidth + 1 })));
    expect(parts.length).toBeGreaterThanOrEqual(2);
    for (const p of parts) {
      expect(p.px).toBeGreaterThanOrEqual(12);
      expect(p.cut).toBe(false);
      expect(p.top).toBeGreaterThanOrEqual(block.y - 1);
      expect(p.bottom).toBeLessThanOrEqual(block.y + block.height + 1);
    }

    // Nothing on the calendar is smaller than 12, and the times are 13 and more.
    const small = (root: string) => id(page, root).locator('[dir]').evaluateAll((els) => els.filter((e) => e.textContent).map((e) => parseFloat(getComputedStyle(e).fontSize)).sort((a, b) => a - b)[0]);
    expect(await small('queue-calendar')).toBeGreaterThanOrEqual(12);
    expect(await small('cal-times')).toBeGreaterThanOrEqual(13);

    for (const width of [1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(id(page, `cal-col-${s.adamId}`)).toBeVisible();
      await expect(idStarts(page, 'cal-col-').first()).toHaveAttribute('data-testid', 'cal-col-any');
      await shot(page, `${mode}-${lang}-${width}`);
      expect(await small('queue-calendar')).toBeGreaterThanOrEqual(12);
      // The names stay on top while the times scroll.
      await expect(id(page, `cal-block-${short}`)).toBeInViewport();
      const head = (await id(page, `cal-col-${s.adamId}`).boundingBox())!.y;
      await id(page, 'calendar-scroll').evaluate((e) => e.scrollBy(0, 200));
      await page.waitForTimeout(300);
      expect(Math.abs((await id(page, `cal-col-${s.adamId}`).boundingBox())!.y - head)).toBeLessThanOrEqual(1);
      expect(await small('queue-calendar')).toBeGreaterThanOrEqual(12);
      await id(page, 'calendar-scroll').evaluate((e) => e.scrollBy(0, -200));
    }

    // Today: the red line is in view. It is drawn only inside the hours the calendar shows (bookings from 10 to 18 here), so
    // in the evening and at night there may be none.
    await id(page, 'calendar-today').click();
    if (hour >= 10 && hour <= 18) await expect(id(page, 'calendar-now').first()).toBeInViewport({ timeout: 15_000 });
    else {
      await expect(id(page, 'calendar-scroll')).toBeVisible();
      await page.waitForTimeout(1_000);
      if (await id(page, 'calendar-now').count()) await expect(id(page, 'calendar-now').first()).toBeInViewport();
    }
    await shot(page, `${mode}-${lang}-1440-today`);
    if (await id(page, 'calendar-view-rooms').count()) {
      await id(page, 'calendar-next-day').click();
      await id(page, 'calendar-view-rooms').click();
      await expect(idStarts(page, 'cal-col-').first()).toHaveAttribute('data-testid', 'cal-col-noRoom');
      await shot(page, `${mode}-${lang}-1440-rooms`);
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, `${mode}-${lang}-390-rooms`);
    }
  });
}
