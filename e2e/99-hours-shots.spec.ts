/** Review pictures of Special Hours (only in the CI commit): two widths, five languages; nothing wider than the phone. */
import type { Page } from '@playwright/test';

import { admin, createOwner, createStaff, dubaiDate, employeeOf } from './support/api';
import { SERVICE } from './support/catalog';
import { expect, test } from './support/fixtures';
import { id, idStarts, ownerOn } from './support/ui';

test.skip(process.env.E2E_SHOTS !== '1', 'review pictures only');
const LANGS = ['en', 'ar', 'ur', 'es', 'pt'];
const RAMADAN = { en: 'Ramadan Hours', ar: 'ساعات رمضان', hi: 'रमज़ान का समय', ur: 'رمضان کے اوقات', es: 'Horario de Ramadán', fr: 'Horaires du Ramadan', pt: 'Horário do Ramadã' };
type Shot = { name: string; path: string; wait: string; act?: (p: Page) => Promise<void> };

async function pictures(page: Page, mode: string, lang: string, shots: Shot[]) {
  const wide: string[] = [];
  await page.goto('/');
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
    for (const s of shots) {
      await page.goto(s.path);
      await expect((s.wait.endsWith('*') ? idStarts(page, s.wait.slice(0, -1)) : id(page, s.wait)).first()).toBeVisible({ timeout: 30_000 });
      await s.act?.(page);
      await page.waitForTimeout(700);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) wide.push(`${s.name} ${lang} ${width}: ${over}px too wide`);
      await page.screenshot({ path: `e2e-results/hours/${mode}/${s.name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
    }
  }
  expect(wide).toEqual([]);
}

for (const lang of LANGS) {
  test(`pictures ${lang}`, async ({ page, browser, mode }) => {
    test.setTimeout(400_000);
    const owner = await createOwner(mode, { businessName: mode === 'gents' ? 'Al Barsha Gents' : 'Jumeirah Ladies Salon & Spa' });
    const stylist = await createStaff(owner, 'staff', { name: 'Sami' });
    const employee = await employeeOf(stylist.memberId);
    await admin.from('rosters').insert([0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ business_id: owner.businessId, employee_id: employee, weekday, start_time: '10:00', end_time: '20:00' })));
    const ok = async (r: PromiseLike<{ error: unknown }>) => expect((await r).error).toBeNull();
    const { data: s } = await admin.from('services').select('id').eq('business_id', owner.businessId).eq('name', SERVICE[mode].name).single();
    for (const [day, time, guest] of [[1, '11:00', 'Omar'], [1, '15:00', 'Huda'], [2, '12:00', 'Rana']] as const) {
      await ok(owner.client.rpc('create_appointment', { p: { branch_id: owner.branchId, kind: 'booking', guest_name: guest, service_ids: [s!.id], employee_id: employee, scheduled_at: new Date(`${dubaiDate(day)}T${time}:00+04:00`).toISOString() } }));
    }
    const base = { branch_ids: [owner.branchId], holiday: null, names: null, name: null, friday_hours: null, day_end_min: 0, estimated: false, repeats: false, staff: [] };
    await ok(owner.client.rpc('save_special_hours', { p: { ...base, kind: 'closed', name: lang === 'en' ? 'Painting' : null, from: dubaiDate(2), to: dubaiDate(2), hours: null } }));
    await ok(owner.client.rpc('save_special_hours', { p: { ...base, kind: 'open', holiday: 'ramadan', names: RAMADAN, from: dubaiDate(4), to: dubaiDate(33), hours: [[1200, 1560]], friday_hours: [[1260, 1560]], day_end_min: 240, estimated: true } }));
    const now = new Date(Date.now() + 4 * 3600_000);
    const minute = now.getUTCHours() * 60 + now.getUTCMinutes();
    for (const b of [{ key: 'lunch', from_min: 780, to_min: 840 }, { key: 'friday_prayer', from_min: Math.max(0, minute - 20), to_min: Math.min(1440, minute + 60) }]) {
      await ok(owner.client.rpc('save_break', { p: { branch_ids: [owner.branchId], employee_id: null, name: null, weekdays: [0, 1, 2, 3, 4, 5, 6], ...b } }));
    }
    // Two test salons with one name at the same instant can ask for the same link: ask again.
    await expect(async () => { await ok(owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true })); }).toPass({ timeout: 20_000 });
    const { data: branch } = await admin.from('branches').select('booking_slug').eq('id', owner.branchId).single();
    const { data: ramadan } = await admin.from('special_hours').select('group_id').eq('branch_id', owner.branchId).eq('holiday', 'ramadan').single();

    // The salon's own language, for the message and the picture.
    expect((await admin.from('branches').update({ receipt_language: lang }).eq('id', owner.branchId)).error).toBeNull();
    await ownerOn(page, mode, owner.email, owner.password);
    await pictures(page, mode, lang, [
      { name: 'hours', path: '/hours', wait: 'hours-add' },
      { name: 'breaks', path: '/hours', wait: 'hours-add', act: (p) => id(p, 'hours-tabs-breaks').click() },
      { name: 'break-new', path: '/hours', wait: 'hours-add', act: async (p) => { await id(p, 'hours-tabs-breaks').click(); await id(p, 'break-add').click(); } },
      { name: 'to-move', path: '/hours', wait: 'hours-bookings-row', act: (p) => id(p, 'hours-bookings-row').click() },
      { name: 'share', path: '/hours', wait: `hours-share-${ramadan!.group_id}`, act: (p) => id(p, `hours-share-${ramadan!.group_id}`).click() },
      { name: 'edit', path: `/hours/edit?group=${ramadan!.group_id}`, wait: 'hours-kind' },
      { name: 'holidays', path: '/hours/holidays', wait: 'holiday-*' },
      { name: 'usual', path: '/settings/hours', wait: 'branch-day-end' },
      { name: 'usual-day', path: '/settings/hours', wait: 'usual-mon', act: async (p) => { await id(p, 'usual-mon').click(); await id(p, 'usual-mon-ranges').scrollIntoViewIfNeeded(); } },
      { name: 'home', path: '/', wait: 'home-hours', act: (p) => id(p, 'home-hours').scrollIntoViewIfNeeded() },
      { name: 'queue', path: '/queue', wait: 'queue-view-list', act: async (p) => { await id(p, 'queue-view-list').click(); await expect(id(p, 'day-hours')).toBeVisible(); } },
      { name: 'calendar', path: '/queue?day=tomorrow', wait: 'queue-view-calendar', act: async (p) => { await id(p, 'queue-view-calendar').click(); await expect(id(p, 'queue-calendar')).toBeVisible(); await id(p, 'calendar-next-person').click().catch(() => {}); } },
      { name: 'attendance', path: '/attendance', wait: 'day-hours' },
    ]);
    await page.goto('/hours');
    await id(page, `hours-share-${ramadan!.group_id}`).click();
    const [file] = await Promise.all([page.waitForEvent('download'), id(page, 'share-picture').click()]);
    await file.saveAs(`e2e-results/hours/picture/${mode}-${lang}.png`);
    const visitor = await (await browser.newContext()).newPage();
    await pictures(visitor, mode, lang, [
      { name: 'booking', path: `/b/${branch!.booking_slug}`, wait: 'booking-hours' },
      { name: 'booking-night', path: `/b/${branch!.booking_slug}`, wait: 'booking-hours', act: async (p) => { await id(p, `booking-service-${SERVICE[mode].name}`).click(); await id(p, `booking-day-${dubaiDate(4)}`).click(); await id(p, 'booking-time-01:00').scrollIntoViewIfNeeded(); } },
    ]);
  });
}
