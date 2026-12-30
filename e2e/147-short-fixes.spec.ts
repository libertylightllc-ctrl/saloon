/**
 * The short small fixes (owner, 29 Dec 2026): the calendar on a computer shows whole columns with its arrows in the bar, and moves
 * on while a booking is held at its edge; the customer's booking page has the salon's number and says whose time it is; an owner
 * puts a mistyped email right; the reason of an ended session stays. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import en from '../src/locales/en.json';
import { admin, createOwner, dubaiDate, openedConfirmLink } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { field, id, idStarts, ownerOn, queueView, snap, tab, text } from './support/ui';
import { fakeBrowserPush, pushDevice } from './support/webPush';
import { website } from './support/website';

const LANGS = ['en', 'ar', 'ur'] as const;
const LONG = 'Alexandrina Konstantinopoulou Montgomery-Fitzgerald';
const shots = process.env.E2E_SHOTS === '1';

/** So many people with bookings tomorrow; the first of them has one at noon to drag, and the last is free then. */
async function team(s: Salon7, names: string[]) {
  const { businessId: business_id, branchId: branch_id } = s.owner;
  const people = names.length
    ? ok(await admin.from('employees').insert(names.map((full_name) => ({ business_id, branch_id, full_name, role_title: 'staff', active: true }))).select('id, full_name'))!
    : [];
  const day = dubaiDate(1);
  const at = (time: string) => `${day}T${time}:00+04:00`;
  const visit = (employee_id: string, customer_name: string, time: string, status = 'booked') => ({
    business_id, branch_id, customer_name, employee_id, status, source: 'phone', duration_min: 60, business_date: day, scheduled_at: at(time),
  });
  const rows = [visit(s.adamId, 'Drag Guest', '12:00'), visit(s.saraId, 'Lina Haddad', '13:00'), ...people.map((p, i) => visit(p.id as string, ['Maya Saleh', 'Noura Ali', 'Salma Khan', 'Dana Omar'][i % 4]!, i === people.length - 1 ? '16:00' : ['12:00', '14:00'][i % 2]!))];
  const made = ok(await admin.from('appointments').insert(rows).select('id, customer_name'))!;
  ok(await admin.from('appointment_services').insert(made.map((a) => ({ appointment_id: a.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }))).select('id'));
  return { drag: made.find((m) => m.customer_name === 'Drag Guest')!.id as string, people };
}
async function openCalendar(page: Page, lang: string) {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto('/queue');
  await queueView(page, 'calendar');
  await id(page, 'calendar-next-day').click();
  await expect(id(page, 'calendar-scroll')).toBeVisible({ timeout: 30_000 });
}
/** Where each person's column is, the part of the table they are in, and the arrows. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => !e.closest('[aria-hidden="true"]') && e.getBoundingClientRect().width > 0;
    const box = (e: Element) => {
      const r = e.getBoundingClientRect();
      return { x1: r.left, x2: r.right, top: r.top, bottom: r.bottom };
    };
    const calendar = box([...document.querySelectorAll('[data-testid="queue-calendar"]')].find(seen)!);
    const times = box([...document.querySelectorAll('[data-testid="cal-times"]')].find(seen)!);
    const rtl = document.documentElement.dir === 'rtl';
    const [from, to] = rtl ? [calendar.x1, times.x1] : [times.x2, calendar.x2];
    const heads = [...document.querySelectorAll('[data-testid^="cal-col-"]:not([data-testid$="-leave"])')].filter(seen);
    const arrows = [...document.querySelectorAll('[data-testid="scroll-before"], [data-testid="scroll-after"]')].filter(seen).map(box);
    return {
      from, to, arrows,
      columns: heads.map((h) => {
        const range = document.createRange();
        range.selectNodeContents(h.firstElementChild!);
        const words = range.getBoundingClientRect();
        return { ...box(h), name: h.textContent, words: { x1: words.left, x2: words.right, top: words.top, bottom: words.bottom }, cut: (h.firstElementChild as HTMLElement).scrollWidth > (h.firstElementChild as HTMLElement).clientWidth + 1 };
      }),
    };
  });
/** Everyone in sight is there whole, and no arrow stands on a name. */
async function wholeColumns(page: Page) {
  await expect
    .poll(async () => {
      const m = await measure(page);
      const partly = m.columns.filter((c) => c.x2 > m.from + 2 && c.x1 < m.to - 2 && (c.x1 < m.from - 2 || c.x2 > m.to + 2));
      return partly.map((c) => c.name).join(', ') || 'whole';
    }, { timeout: 10_000 })
    .toBe('whole');
  const m = await measure(page);
  const inSight = m.columns.filter((c) => c.x1 >= m.from - 2 && c.x2 <= m.to + 2);
  expect(inSight.length).toBeGreaterThan(0);
  // They fill the width.
  expect(Math.abs(inSight.reduce((sum, c) => sum + c.x2 - c.x1, 0) - (m.to - m.from))).toBeLessThanOrEqual(3);
  for (const c of inSight) {
    expect(c.cut, `${c.name} can be read`).toBe(false);
    for (const a of m.arrows) expect(a.x2 <= c.words.x1 || a.x1 >= c.words.x2 || a.bottom <= c.words.top || a.top >= c.words.bottom, `an arrow on ${c.name}`).toBe(true);
  }
  return { ...m, inSight };
}

for (const lang of LANGS) {
  test(`the calendar on a computer: whole columns, the arrows in the bar: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(300_000);
    const s = await salon7(mode);
    await team(s, ['Mariam', LONG, 'Yousef', 'Huda Saleh', 'Rana']);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.setViewportSize({ width: 1280, height: 860 });
    await openCalendar(page, lang);
    for (const [name, width] of [['tablet', 820], ['laptop', 1100], ['computer', 1440]] as const) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(500);
      while (await id(page, 'scroll-before').count()) {
        await id(page, 'scroll-before').click();
        await page.waitForTimeout(700);
      }
      const seen = new Set<string>();
      for (let i = 0; ; i++) {
        const { inSight, arrows } = await wholeColumns(page);
        inSight.forEach((c) => seen.add(c.name!));
        // The arrows stand in the dark bar, beside the names.
        for (const a of arrows) expect(a.top).toBeGreaterThanOrEqual(inSight[0]!.top - 1);
        for (const a of arrows) expect(a.bottom).toBeLessThanOrEqual(inSight[0]!.bottom + 1);
        if (shots && (i === 0 || inSight.some((c) => c.name!.startsWith('Alexandrina')))) await snap(page, `cal-${name}-${lang}-${i}`, mode);
        if (!(await id(page, 'scroll-after').count())) break;
        await id(page, 'scroll-after').click();
        await page.waitForTimeout(700);
      }
      // Tapping through shows everyone.
      expect(seen.size).toBe((await measure(page)).columns.length);
    }
    // Moved by hand it comes to rest at a whole column.
    await page.setViewportSize({ width: 1100, height: 860 });
    await page.waitForTimeout(500);
    await id(page, 'calendar-scroll').hover();
    await page.mouse.wheel(lang === 'en' ? -130 : 130, 0);
    await page.waitForTimeout(900);
    await wholeColumns(page);
  });

  test(`a booking held at the edge moves the table: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(240_000);
    const s = await salon7(mode);
    const { drag, people } = await team(s, ['Mariam', 'Yousef', 'Huda Saleh', 'Rana', 'Salma']);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.setViewportSize({ width: 1100, height: 860 });
    await openCalendar(page, lang);
    const block = id(page, `cal-block-${drag}`);
    await expect(block).toBeVisible();
    const last = people.at(-1)!.id as string;
    const { inSight, from, to, columns } = await wholeColumns(page);
    expect(columns.length).toBeGreaterThan(inSight.length);
    const start = (await block.boundingBox())!;
    const [x, y] = [start.x + start.width / 2, start.y + 12];
    const edge = lang === 'en' ? to - 15 : from + 15;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x + ((edge - x) * i) / 12, y + (60 * i) / 12);
    // Held there: on, one person at a time, until the last one is in sight.
    await expect.poll(async () => {
      const m = await measure(page);
      const box = (await id(page, `cal-col-${last}`).boundingBox())!;
      return box.x >= m.from - 3 && box.x + box.width <= m.to + 3;
    }, { timeout: 15_000 }).toBe(true);
    if (shots) await snap(page, `cal-drag-${lang}`, mode);
    // Away from the edge first: the table may just be going on by one more person. Then to where the last one stands now.
    await page.mouse.move((from + to) / 2, y + 60, { steps: 5 });
    await page.waitForTimeout(900);
    const target = (await id(page, `cal-col-${last}`).boundingBox())!;
    await page.mouse.move(target.x + target.width / 2, y + 60, { steps: 5 });
    await page.mouse.up();
    await expect(id(page, 'move-confirm')).toContainText('Salma');
    await id(page, 'move-yes').click();
    await expect(id(page, 'move-done')).toBeVisible();
    const { data } = await admin.from('appointments').select('employee_id, scheduled_at').eq('id', drag).single();
    expect(data!.employee_id).toBe(last);
    expect(new Date(data!.scheduled_at as string).toISOString()).toContain('T08:30');
  });
}

test('few people: no arrows, the columns fill the width; a phone keeps its calendar', async ({ page, mode }) => {
  test.setTimeout(180_000);
  const s = await salon7(mode);
  await team(s, []);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await page.setViewportSize({ width: 1280, height: 860 });
  await openCalendar(page, 'en');
  const { arrows, inSight, columns } = await wholeColumns(page);
  expect(arrows).toEqual([]);
  expect(inSight.length).toBe(columns.length);
  if (shots) await snap(page, 'cal-few', mode);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(id(page, 'calendar-people')).toBeVisible();
  await expect(idStarts(page, 'cal-body-')).toHaveCount(1);
  if (shots) await snap(page, 'cal-phone', mode);
});

/** A booking in 5 hours: too late to change online (12 hours by default). */
async function soon(s: Salon7) {
  const at = new Date(Math.ceil(Date.now() / 1_800_000) * 1_800_000 + 5 * 3_600_000);
  const token = `e2e${s.owner.branchId.replace(/-/g, '').slice(0, 21)}`;
  const row = ok(
    await admin.from('appointments').insert({
      business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name: 'Maya', employee_id: s.saraId, status: 'booked', source: 'app', duration_min: 60,
      business_date: at.toLocaleDateString('en-CA', { timeZone: 'Asia/Qatar' }), scheduled_at: at.toISOString(), booking_token: token,
    }).select('id').single(),
  )!;
  ok(await admin.from('appointment_services').insert({ appointment_id: row.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 60 }).select('id'));
  return { token, id: row.id as string };
}

test('Your Booking: the salon’s number with Call and WhatsApp, and whose time it is', async ({ browser, mode }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode);
  ok(await admin.from('businesses').update({ timezone: 'Asia/Qatar', country_code: 'QA' }).eq('id', s.owner.businessId).select('id'));
  ok(await admin.from('branches').update({ phone: '+974 4412 3456' }).eq('id', s.owner.branchId).select('id'));
  const { token } = await soon(s);
  const phone = async (timezoneId: string, lang = 'en', standalone = false) => {
    const context = await browser.newContext({ timezoneId, viewport: { width: 390, height: 844 } });
    await fakeBrowserPush(context, pushDevice());
    await context.addInitScript(([l, app]) => {
      localStorage.setItem('settings.language', l as string);
      if (app) Object.defineProperty(navigator, 'standalone', { value: true });
    }, [lang, standalone] as const);
    const p = await context.newPage();
    await p.goto(`/booking/${token}`);
    await expect(id(p, 'my-booking-status')).toBeVisible({ timeout: 30_000 });
    return p;
  };
  // In Dubai: another clock than the salon's.
  const abroad = await phone('Asia/Dubai');
  await expect(id(abroad, 'salon-time').first()).toHaveText('Salon time (Doha)');
  await expect(id(abroad, 'booking-too-late')).toContainText('call the salon');
  await expect(id(abroad, 'booking-phone')).toContainText('+974 4412 3456');
  await expect(id(abroad, 'booking-call')).toHaveCount(1);
  await expect(id(abroad, 'booking-whatsapp')).toHaveCount(1);
  await expect(id(abroad, 'booking-keep-link')).toBeVisible();
  if (shots) await abroad.screenshot({ path: `e2e-results/shots/${mode}-booking-en.png`, fullPage: true });
  // Once this phone gets the reminders, the line about keeping the page goes.
  if (await id(abroad, 'remind-me').count()) {
    await id(abroad, 'remind-me').click();
    await expect(id(abroad, 'remind-card-on')).toBeVisible();
    await abroad.reload();
    await expect(id(abroad, 'my-booking-status')).toBeVisible();
    await expect(id(abroad, 'booking-keep-link')).toHaveCount(0);
  }
  for (const lang of ['ar', 'ur']) {
    const p = await phone('Asia/Dubai', lang);
    await expect(id(p, 'salon-time').first()).toBeVisible();
    if (shots) await p.screenshot({ path: `e2e-results/shots/${mode}-booking-${lang}.png`, fullPage: true });
    await p.context().close();
  }
  // In Doha, from the page's own icon: no time zone, nothing about bookmarks.
  const home = await phone('Asia/Qatar', 'en', true);
  await expect(id(home, 'salon-time')).toHaveCount(0);
  await expect(id(home, 'booking-keep-link')).toHaveCount(0);
  if (shots) await home.screenshot({ path: `e2e-results/shots/${mode}-booking-from-icon.png`, fullPage: true });
  await home.context().close();
  // No number saved: it does not say "call".
  ok(await admin.from('branches').update({ phone: null }).eq('id', s.owner.branchId).select('id'));
  await abroad.reload();
  await expect(id(abroad, 'booking-too-late')).toHaveText(en.booking.tooLateNoPhone);
  await expect(id(abroad, 'booking-call')).toHaveCount(0);
  await expect(id(abroad, 'booking-whatsapp')).toHaveCount(0);
  if (shots) await abroad.screenshot({ path: `e2e-results/shots/${mode}-booking-no-number.png`, fullPage: true });
  // The booking page says whose time it is too.
  await abroad.goto(`/b/${s.slug}`);
  await id(abroad, `booking-service-${s.service}`).click();
  await id(abroad, `booking-day-${dubaiDate(2)}`).click();
  await expect(id(abroad, 'salon-time').first()).toBeVisible({ timeout: 20_000 });
  await abroad.context().close();
});

const confirmed = async (email: string) => (await admin.from('email_confirmations').select('how').eq('email', email).maybeSingle()).data?.how ?? null;

test('a mistyped email is asked about at sign-up, and it can stay', async ({ page, mode }) => {
  const name = `typo-${mode}-${Date.now()}`;
  await page.goto('/sign-up');
  await field(page, 'name').fill('Mona Owner');
  await field(page, 'email').fill(`${name}@gami.com`);
  await field(page, 'password').fill('Owner1234!');
  await id(page, 'sign-up-submit').click();
  await expect(id(page, 'email-question')).toContainText(`${name}@gmail.com`);
  await id(page, 'email-question').scrollIntoViewIfNeeded();
  if (shots) await snap(page, 'signup-question', mode);
  // Nobody is stopped: kept as typed, the account is made.
  await id(page, 'email-question-no').click();
  await expect(id(page, 'setup-next')).toBeVisible({ timeout: 30_000 });
});

test('Wrong Address?: the owner puts the right one in with the password, and confirms it', async ({ page, mode }) => {
  test.setTimeout(180_000);
  const owner = await createOwner(mode, { emailConfirmed: false });
  const other = await createOwner(mode);
  const right = `right-${mode}-${Date.now()}@e2e.test`;
  await ownerOn(page, mode, owner.email, owner.password);
  await id(page, 'wrong-address').click();
  if (shots) await snap(page, 'wrong-address', mode);
  const send = async (email: string, password: string) => {
    await id(page, 'wrong-address-email').fill(email);
    await id(page, 'wrong-address-password').fill(password);
    await id(page, 'wrong-address-send').click();
  };
  await send(right, 'not-the-password');
  await expect(id(page, 'wrong-address-error')).toHaveText(en.errors.wrong_current_password);
  await send(other.email, owner.password);
  await expect(id(page, 'wrong-address-error')).toHaveText(en.errors.email_taken);
  const since = Date.now();
  await send(right, owner.password);
  await expect(id(page, 'wrong-address-done')).toContainText(right, { timeout: 30_000 });
  await expect(id(page, 'confirm-email-banner')).toContainText(`we sent a link to ${right}`);
  if (shots) await snap(page, 'wrong-address-done', mode);
  // Changing it is not confirming it: that takes the link in the new inbox.
  expect(await confirmed(right)).toBeNull();
  await page.goto(await openedConfirmLink(right, since));
  await expect.poll(() => confirmed(right), { timeout: 20_000 }).toBe('link');
  // A confirmed address changes in Profile only.
  const token = (await owner.client.auth.signInWithPassword({ email: right, password: owner.password })).data.session!.access_token;
  const again = await owner.client.functions.invoke('correct-email', { body: { email: `x-${right}`, password: owner.password }, headers: { Authorization: `Bearer ${token}` } });
  expect((again.error as { context?: Response } | null)?.context?.status).toBe(403);
});

test('"Your session ended" is still said after a reload and in another tab, until it was read', async ({ page, context, mode }) => {
  test.setTimeout(180_000);
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await website(page);
  await page.route('**/robots.txt', (route) => route.fulfill({ contentType: 'text/plain', body: '' }));
  await page.goto('/robots.txt');
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => /^sb-.+-auth-token$/.test(k))!;
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), expires_at: 1, refresh_token: 'gone' }));
  });
  await page.goto('/customers');
  const notice = (p: Page) => id(p, 'session-notice');
  await expect(notice(page)).toContainText(en.errors.not_signed_in, { timeout: 30_000 });
  await page.reload();
  await expect(notice(page)).toContainText(en.errors.not_signed_in, { timeout: 30_000 });
  const second = await context.newPage();
  await second.goto('/sign-in');
  await expect(notice(second)).toContainText(en.errors.not_signed_in, { timeout: 30_000 });
  await second.close();
  // Signed in again it is over, also after the person signs out themselves.
  await field(page, 'email').fill(owner.email);
  await field(page, 'password').fill(owner.password);
  await id(page, 'sign-in-submit').click();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
  await tab(page, 'more');
  await id(page, 'sign-out').click();
  await expect(page.locator('#hero-title')).toBeVisible();
  await page.goto('/sign-in');
  await expect(text(page, en.auth.signIn.title).first()).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});
