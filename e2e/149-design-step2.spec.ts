/**
 * The new look, step 2 (owner, 29 Dec 2026): a new salon's own Home with Not Now, Home for the owner, the front desk and a stylist with
 * only the numbers each had before, and the Queue on an empty day. With E2E_SHOTS=1 it keeps pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, createOwner, dubaiDate, refundSale, sellCustom, sellService } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7, type Salon7 } from './support/salon7';
import { expectMoney, id, idStarts, ownerOn, queueView, staffOn, text } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const COMPUTER = { width: 1280, height: 860 };
/** One long picture: the screen made as tall as the page in it. */
async function shoot(page: Page, name: string, tall = true) {
  if (!shots) return;
  const size = page.viewportSize()!;
  if (tall) {
    const height = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => (d.scrollHeight > d.clientHeight && getComputedStyle(d).overflowY !== 'visible' ? d.scrollHeight : 0))));
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, Math.min(4000, height + 300)) });
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: `e2e-results/shots/d2-${name}.png` });
  await page.setViewportSize(size);
}
async function open(page: Page, path: string, lang = 'en') {
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  await page.goto(path);
  await page.waitForLoadState('networkidle').catch(() => undefined);
}
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

/** Two waiting or booked visits today and three days of sales; one of today's is partly refunded. */
async function busyDay(s: Salon7) {
  const day = dubaiDate(0);
  const rows = [['Maya Saleh', '00:10', 'waiting', s.saraId], ['Noura Ali', '23:30', 'booked', s.saraId], ['Salma Khan', '23:45', 'booked', s.adamId]] as const;
  const made = ok(
    await admin.from('appointments').insert(
      rows.map(([customer_name, time, status, employee_id]) => ({
        business_id: s.owner.businessId, branch_id: s.owner.branchId, customer_name, employee_id, status, source: 'phone', duration_min: 30, business_date: day, scheduled_at: `${day}T${time}:00+04:00`,
      })),
    ).select('id'),
  )!;
  ok(await admin.from('appointment_services').insert(made.map((a) => ({ appointment_id: a.id, service_id: s.serviceId, name_snapshot: s.service, price_minor: 8_000, duration_min: 30 }))).select('id'));
  for (const [back, cash] of [[1, 9_000], [3, 26_000]] as const) {
    const old = await sellCustom(s.owner.client, s.owner, { cash });
    ok(await admin.from('sales').update({ business_date: dubaiDate(-back) }).eq('id', old.sale_id).select('id'));
    ok(await admin.from('journal_entries').update({ business_date: dubaiDate(-back) }).eq('source_id', old.sale_id).select('id'));
  }
  await sellService(s.owner.client, s.owner, s.service);
  const card = await sellCustom(s.owner.client, s.owner, { card: 15_000 });
  await refundSale(s.owner, card.sale_id, 2_000, 'card');
}

test.describe('a new salon', () => {
  test.use({ newHome: true });

  test('its own Home: what is done, Not Now for each step, and the usual Home once a sale is made', async ({ page, mode }) => {
    test.setTimeout(180_000);
    const owner = await createOwner(mode, { openingCash: 0 });
    await page.setViewportSize(PHONE);
    await ownerOn(page, mode, owner.email, owner.password);
    await expect(id(page, 'new-home')).toBeVisible({ timeout: 30_000 });
    await expect(id(page, 'home-greeting')).toContainText('Welcome,');
    await expect(id(page, 'new-home-progress')).toContainText(/[1-4] of 5/);
    await expect(idStarts(page, 'new-step-').first()).toBeVisible();
    await expect(id(page, 'new-step-type')).toContainText('United Arab Emirates');
    await fits(page);
    await shoot(page, `${mode}-new-en`);
    // Each step opens its page.
    await id(page, 'new-step-services-open').click();
    await expect(page).toHaveURL(/\/services/);
    await page.goBack();
    // Not Now stays put off after a new start, and the step can still be opened.
    await id(page, 'new-step-team-later').click();
    await expect(id(page, 'new-step-team')).toContainText('Put off for later');
    await page.reload();
    await expect(id(page, 'new-step-team')).toContainText('Put off for later');
    await expect(id(page, 'new-step-team-open')).toBeVisible();
    if (shots) {
      for (const lang of ['ar', 'ur']) {
        await open(page, '/', lang);
        await expect(id(page, 'new-home')).toBeVisible();
        await shoot(page, `${mode}-new-${lang}`);
      }
      await page.setViewportSize(COMPUTER);
      await open(page, '/');
      await expect(id(page, 'new-home')).toBeVisible();
      await shoot(page, `${mode}-new-computer`);
      await page.setViewportSize(PHONE);
    }
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, '/', 'ar');
    await expect(id(page, 'new-home')).toBeVisible();
    await fits(page);
    await page.setViewportSize(PHONE);
    // The first sale: the usual Home, with its numbers.
    await sellCustom(owner.client, owner, { cash: 5_000 });
    await open(page, '/');
    await expectMoney(page, 'kpi-sales-value', 5_000);
    await expect(id(page, 'new-home')).toHaveCount(0);
  });

  test('the usual Home can be chosen at once, and a visit today brings it too', async ({ page, mode, device }) => {
    const owner = await createOwner(mode);
    await ownerOn(page, mode, owner.email, owner.password);
    await id(page, 'new-home-usual').click();
    await expect(id(page, 'kpi-sales')).toBeVisible();
    await page.reload();
    await expect(id(page, 'kpi-sales')).toBeVisible();
    const other = await device();
    await ownerOn(other, mode, owner.email, owner.password);
    await expect(id(other, 'new-home')).toBeVisible();
    ok(await admin.from('appointments').insert({ business_id: owner.businessId, branch_id: owner.branchId, customer_name: 'Maya Saleh', status: 'waiting', source: 'walk_in', duration_min: 30, business_date: dubaiDate(0), scheduled_at: new Date().toISOString() }).select('id'));
    await other.reload();
    await expect(id(other, 'kpi-sales')).toBeVisible();
    await expect(text(other, 'Maya Saleh').first()).toBeVisible();
  });
});

test('Home for each login, with only the numbers it had', async ({ page, mode, device }) => {
  test.setTimeout(300_000);
  const s = await salon7(mode);
  await busyDay(s);
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  // The owner: sales before refunds, the refund on a line of its own, yesterday's difference, seven days.
  await expectMoney(page, 'kpi-sales-value', 23_000);
  await expect(id(page, 'home-refunded')).toContainText('20.00');
  await expect(id(page, 'home-sales-change')).toContainText('140.00');
  await expect(id(page, 'home-revenue-7d')).toContainText('580.00');
  await expect(id(page, 'home-paid-today')).toContainText('Card');
  await expect(id(page, 'home-mix-card')).toContainText('150.00');
  await expect(id(page, 'home-top-services')).toContainText(`${s.service} · 1×`);
  await id(page, 'home-sales-note').click();
  await expect(text(page, 'Refunds are not taken off this number.').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(id(page, 'kpi-sales')).toBeVisible();
  await fits(page);
  await shoot(page, `${mode}-owner-en`);
  for (const lang of ['ar', 'ur']) {
    await open(page, '/', lang);
    await expect(id(page, 'kpi-sales')).toBeVisible();
    await shoot(page, `${mode}-owner-${lang}`);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, '/', 'ar');
  await expect(id(page, 'kpi-sales')).toBeVisible();
  await fits(page);
  await page.setViewportSize(COMPUTER);
  await open(page, '/');
  await expect(id(page, 'kpi-sales')).toBeVisible();
  await expect(id(page, 'home-attention')).toBeVisible();
  await shoot(page, `${mode}-owner-computer`);

  // The front desk: today only, no week and no yesterday.
  const desk = await device();
  await desk.setViewportSize(PHONE);
  await staffOn(desk, mode, s.owner.code, s.front.username, s.front.password);
  await expect(id(desk, 'home-count-waiting')).toContainText('1', { timeout: 30_000 });
  await expect(id(desk, 'home-count-booked')).toContainText('2');
  await expectMoney(desk, 'kpi-sales-value', 23_000);
  await expect(id(desk, 'home-revenue-7d')).toHaveCount(0);
  await expect(id(desk, 'home-sales-change')).toHaveCount(0);
  await expect(id(desk, 'home-close-day')).toBeVisible();
  await expect(idStarts(desk, 'home-queue-start-')).toHaveCount(1);
  await fits(desk);
  await shoot(desk, `${mode}-desk-en`);

  // The stylist: only their own visits and numbers, no money of the salon.
  const sara = await device();
  await sara.setViewportSize(PHONE);
  await staffOn(sara, mode, s.owner.code, s.sara.username, s.sara.password);
  await expect(text(sara, 'Maya Saleh').first()).toBeVisible({ timeout: 30_000 });
  await expect(id(sara, 'kpi-my-sales')).toBeVisible();
  for (const none of ['kpi-sales', 'kpi-expected-cash', 'kpi-money-out', 'home-paid-today', 'home-attention', 'home-revenue-7d', 'activity-row']) await expect(id(sara, none)).toHaveCount(0);
  await expect(text(sara, 'Salma Khan')).toHaveCount(0);
  await fits(sara);
  await shoot(sara, `${mode}-stylist-en`);
});

test('the Queue on an empty day: free half-hours to tap, other days in the calendar', async ({ page, mode }) => {
  test.setTimeout(180_000);
  const s = await salon7(mode);
  await page.setViewportSize(PHONE);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await open(page, '/queue');
  // A ladies salon's Queue opens on the calendar.
  await queueView(page, 'list');
  await expect(id(page, 'queue-empty-day')).toContainText('No bookings today yet', { timeout: 30_000 });
  await expect(id(page, 'empty-share')).toBeVisible();
  // Without a visit there is nothing to count or to pick from.
  await expect(page.locator('[data-testid^="queue-filter"]')).toHaveCount(0);
  await fits(page);
  await shoot(page, `${mode}-empty-queue-en`);
  const slot = idStarts(page, 'empty-slot-').first();
  // Late in the evening no free time is left today.
  if (await slot.count()) {
    await slot.click();
    await expect(page).toHaveURL(/\/appointment\/new\?.*at=/);
    await page.goBack();
  }
  await id(page, 'empty-walk-in').click();
  await expect(page).toHaveURL(/kind=walk_in/);
  await page.goBack();
  await id(page, `day-${dubaiDate(1)}`).click();
  await expect(id(page, 'queue-calendar')).toBeVisible();
  await expect(id(page, `day-${dubaiDate(1)}`)).toHaveAttribute('aria-pressed', 'true');
  await shoot(page, `${mode}-calendar-en`, false);
  if (shots) {
    await open(page, '/queue', 'ar');
    await queueView(page, 'list');
    await shoot(page, `${mode}-empty-queue-ar`);
    await page.setViewportSize(COMPUTER);
    await open(page, '/queue');
    await queueView(page, 'list');
    await shoot(page, `${mode}-empty-queue-computer`);
  }
});
