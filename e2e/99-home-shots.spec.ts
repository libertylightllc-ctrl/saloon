/** Review pictures of Home Service (only in the CI commit), on the real map: two widths, in seven languages. */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { bookHome, DAY, homeSalon, MAP_BROWSER } from './support/home';
import { id, idStarts, ownerOn, staffOn } from './support/ui';

test.skip(process.env.E2E_SHOTS !== '1', 'review pictures only');
test.use({ launchOptions: MAP_BROWSER });
const LANGS = ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt'];
type Shot = { name: string; path: string; wait: string; map?: boolean; act?: (p: Page) => Promise<void> };

async function pictures(page: Page, mode: string, lang: string, shots: Shot[], wrong: string[]) {
  await page.goto('/');
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
    for (const s of shots) {
      try {
        await page.goto(s.path);
        await expect(id(page, s.wait).first()).toBeVisible({ timeout: 30_000 });
        await s.act?.(page);
        if (s.map) {
          await expect(page.locator('[data-map="ready"]').first()).toBeVisible({ timeout: 30_000 });
          await page.waitForTimeout(2500);
        }
      } catch (e) {
        wrong.push(`${s.name} ${lang} ${width}: ${String(e).split('\n')[0]}`);
      }
      await page.waitForTimeout(800);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) wrong.push(`${s.name} ${lang} ${width}: ${over}px too wide`);
      const cut = await page.evaluate(() => {
        const w = window.innerWidth;
        return [...document.querySelectorAll('[role="button"],[role="tab"],[role="switch"],input')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            if (!(r.width > 0 && r.top < window.innerHeight && r.bottom > 0) || (r.left >= -1 && r.right <= w + 1)) return false;
            for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
            return !e.closest('[aria-hidden="true"]');
          })
          .map((e) => (e as HTMLElement).innerText?.slice(0, 30) || e.getAttribute('data-testid'));
      });
      if (cut.length) wrong.push(`${s.name} ${lang} ${width}: off the screen: ${cut.join(' | ')}`);
      await page.screenshot({ path: `shots-out/${mode}/${s.name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 78 });
    }
  }
}
const see = (t: string) => async (p: Page) => {
  await id(p, t).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await p.mouse.wheel(0, 0);
};

for (const lang of LANGS) {
  test(`pictures ${lang}`, async ({ page, browser, mode }) => {
    test.setTimeout(900_000);
    const wrong: string[] = [];
    const s = await homeSalon(mode, { businessName: mode === 'gents' ? 'Al Barsha Gents' : 'Jumeirah Ladies Salon & Spa' });
    const { owner } = s;
    await admin.from('branches').update({ name: mode === 'gents' ? 'Al Barsha' : 'Jumeirah' }).eq('id', owner.branchId);
    const ok = async (r: PromiseLike<{ error: unknown }>) => expect((await r).error).toBeNull();
    // A drawn area beside the circle.
    await ok(owner.client.rpc('save_area', { p: { branch_id: owner.branchId, name: 'Marina', shape: 'drawn', points: [[25.06, 55.11], [25.06, 55.16], [25.1, 55.16], [25.1, 55.11]], fee_kind: 'fixed', fee_minor: 4_000, min_order_minor: 0 } }));
    const change = await bookHome(s, '16:00', dubaiDate(3));
    const next = await bookHome(s, '12:00');
    await bookHome(s, '14:30');
    // One done and paid in cash (the owner records it), its cash still with Aisha.
    const paid = await bookHome(s, '09:00');
    await ok(owner.client.rpc('visit_step', { p_id: paid, p_step: 'arrived' }));
    await ok(owner.client.rpc('visit_step', { p_id: paid, p_step: 'done' }));
    const sold = await owner.client.rpc('create_sale', {
      p: { branch_id: owner.branchId, appointment_id: paid, customer_id: s.customerId, lines: [{ kind: 'service', service_id: s.serviceId, employee_id: s.employeeId, qty: 1 }], payments: [{ method: 'cash', amount_minor: 12_390 }] },
    });
    expect(sold.error).toBeNull();
    const saleId = (sold.data as { sale_id: string }).sale_id;
    const { data: rows } = await admin.from('appointments').select('id, booking_token').eq('branch_id', owner.branchId);
    const token = rows!.find((r) => r.id === next)!.booking_token as string;
    const { data: receipt } = await admin.from('sales').select('*').eq('id', saleId).single();
    const link = (receipt as Record<string, unknown>).receipt_token as string | undefined;

    const newVisit = async (p: Page) => {
      await id(p, 'appt-place-home').click();
      await id(p, 'customer-search').fill('Rania');
      await id(p, 'customer-result-Rania Karim').click();
      await id(p, `pick-service-${s.service}`).click();
    };
    await ownerOn(page, mode, owner.email, owner.password);
    await pictures(page, mode, lang, [
      { name: 'settings', path: '/settings/home-service', wait: 'home-pin', map: true },
      { name: 'settings-areas', path: '/settings/home-service', wait: 'home-areas-map', map: true, act: see('home-areas-map') },
      { name: 'settings-travel', path: '/settings/home-service', wait: 'home-travel-min', act: see('home-travel-min') },
      { name: 'area', path: '/settings/home-service', wait: 'area-Near Us', map: true, act: (p) => id(p, 'area-Near Us').click() },
      { name: 'service', path: `/services/form?id=${s.serviceId}`, wait: 'service-place', act: see('service-place') },
      { name: 'book', path: '/appointment/new?kind=booking', wait: 'appt-place-home', act: newVisit },
      { name: 'book-address', path: '/appointment/new?kind=booking', wait: 'appt-place-home', act: async (p) => { await newVisit(p); await see('home-address')(p); } },
      { name: 'book-new-address', path: '/appointment/new?kind=booking', wait: 'appt-place-home', map: true, act: async (p) => { await newVisit(p); await id(p, 'home-new-address').click(); await see('home-address-form')(p); } },
      { name: 'day-all', path: '/home-visits', wait: `date-${DAY}`, act: async (p) => { await id(p, `date-${DAY}`).click(); await expect(id(p, 'home-visit-Rania Karim').first()).toBeVisible(); } },
      { name: 'queue', path: '/queue', wait: 'queue-view-list', act: async (p) => { await id(p, 'queue-view-list').click(); await id(p, 'queue-day-week').click(); await expect(idStarts(p, 'queue-row-').first()).toBeVisible(); } },
      { name: 'closing', path: '/cash-closing', wait: 'with-stylists', act: see('with-stylists') },
      { name: 'closing-hand-in', path: '/cash-closing', wait: 'hand-in-Aisha', act: (p) => id(p, 'hand-in-Aisha').click() },
      { name: 'report', path: '/reports?type=home_visits', wait: 'report-type-home_visits' },
      { name: 'sale', path: `/sales/${saleId}`, wait: 'sale-print' },
      { name: 'customer', path: `/customers/${s.customerId}`, wait: 'customer-addresses', act: see('customer-addresses') },
      { name: 'help', path: '/help/home-service-setup', wait: 'help-short' },
    ], wrong);
    void change;

    const phone = await (await browser.newContext()).newPage();
    await staffOn(phone, mode, owner.code, s.stylist.username, s.stylist.password);
    const toDay = async (p: Page) => { await id(p, `date-${DAY}`).click(); await expect(id(p, 'home-visit-Rania Karim').first()).toBeVisible(); };
    await pictures(phone, mode, lang, [
      { name: 'stylist-day', path: '/home-visits', wait: `date-${DAY}`, act: toDay },
      { name: 'stylist-way', path: '/home-visits', wait: `date-${DAY}`, act: async (p) => { await toDay(p); const way = id(p, 'home-visit-on_my_way'); if (await way.count()) await way.first().click(); await expect(id(p, 'on-my-way')).toBeVisible(); } },
    ], wrong);
    await ok(owner.client.rpc('visit_step', { p_id: next, p_step: 'arrived' }));
    await ok(owner.client.rpc('visit_step', { p_id: next, p_step: 'done' }));
    await pictures(phone, mode, lang, [
      { name: 'stylist-pay', path: '/home-visits', wait: `date-${DAY}`, act: async (p) => { await toDay(p); await id(p, 'home-visit-pay').click(); await id(p, 'checkout').click(); await expect(id(p, 'home-cash')).toBeVisible(); await id(p, 'travel-fee-line').scrollIntoViewIfNeeded(); } },
    ], wrong);

    const visitor = await (await browser.newContext()).newPage();
    const online = (dx: number, dy: number) => async (p: Page) => {
      await id(p, 'booking-place-home').click();
      await id(p, `booking-service-${s.service}`).click();
      await id(p, 'booking-address-building').fill('Villa 12');
      await id(p, 'booking-address-area').fill('Al Safa 2');
      await id(p, 'booking-address-city').fill('Dubai');
      const map = id(p, 'booking-pin');
      await expect(map.locator('[data-map="ready"]')).toBeVisible({ timeout: 30_000 });
      const box = (await map.boundingBox())!;
      await map.click({ position: { x: box.width / 2 + dx, y: box.height / 2 + dy } });
    };
    const page1 = `/b/${s.slug}`;
    await pictures(visitor, mode, lang, [
      { name: 'online', path: page1, wait: 'booking-place-home', act: (p) => id(p, 'booking-place-home').click() },
      { name: 'online-pin', path: page1, wait: 'booking-place-home', map: true, act: async (p) => { await online(65, 45)(p); await expect(id(p, 'booking-travel-fee')).toBeVisible(); await see('booking-address-area')(p); } },
      { name: 'online-times', path: page1, wait: 'booking-place-home', act: async (p) => { await online(65, 45)(p); await expect(id(p, 'booking-travel-fee')).toBeVisible(); await id(p, `booking-day-${DAY}`).click(); await id(p, 'booking-time-18:00').click(); await see('booking-travel-fee')(p); } },
      { name: 'online-outside', path: page1, wait: 'booking-place-home', map: true, act: async (p) => { await online(130, 100)(p); await expect(id(p, 'booking-home-ask')).toBeVisible(); await see('booking-pin')(p); } },
      { name: 'online-booked', path: `/booking/${token}`, wait: 'my-booking-home' },
      ...(link ? [{ name: 'receipt', path: `/r/${link}`, wait: 'receipt-download' }] : []),
    ], wrong);
    expect(wrong).toEqual([]);
  });
}
