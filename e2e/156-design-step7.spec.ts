/**
 * The new look, step 7 (owner, 29 Dec 2026): the customer's booking page. The salon and the language at the top, a circle for each
 * person, seven days and More Days, what was chosen by the button, and the salon's own limit for a change. With E2E_SHOTS=1 it keeps
 * pictures for the owner.
 */
import type { Page } from '@playwright/test';

import M from '../src/theme/midnight.json';
import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok, petSalon, withVan } from './support/petSalon';
import { salon7, visitorDetails } from './support/salon7';
import { cssColour, id } from './support/ui';

const shots = process.env.E2E_SHOTS === '1';
const PHONE = { width: 390, height: 844 };
const shoot = (page: Page, name: string) => page.screenshot({ path: `e2e-results/shots/d7-${name}.png` });
const ready = async (page: Page) => {
  await expect(id(page, 'booking-salon')).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle').catch(() => undefined);
};

test('a booking from the top to the end', async ({ page, mode }) => {
  const s = await salon7(mode, { days_ahead: 30 });
  await page.setViewportSize(PHONE);
  await page.goto(`/b/${s.slug}`);
  await ready(page);
  // Seven days, then the rest.
  await expect(page.locator('[data-testid^="booking-day-"]')).toHaveCount(7);
  await id(page, 'booking-more-days').click();
  expect(await page.locator('[data-testid^="booking-day-"]').count()).toBeGreaterThan(20);
  await id(page, `booking-service-${s.service}`).click();
  await id(page, 'booking-staff-Sara').click();
  await id(page, `booking-day-${dubaiDate(2)}`).click();
  await id(page, 'booking-time-12:00').click();
  await expect(id(page, 'booking-when')).toContainText('Sara');
  await expect(id(page, 'booking-summary')).toContainText('80.00');
  await expect(id(page, 'booking-good-to-know')).toContainText('until 12 hours before');
  if (shots) await shoot(page, `booking-chosen-${mode}-phone`);
  await visitorDetails(page, 'Rana Booker');
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-booking-status')).toBeVisible();
});

test('the limit of the salon, and nothing promised when it has passed', async ({ page, mode }) => {
  const s = await salon7(mode);
  const now = ok(await admin.from('branches').select('settings').eq('id', s.owner.branchId).single());
  ok(await admin.from('branches').update({ settings: { ...(now!.settings as object), cancel_cutoff_hours: 72 } }).eq('id', s.owner.branchId).select('id'));
  await page.goto(`/b/${s.slug}`);
  await ready(page);
  await expect(id(page, 'booking-good-to-know')).toContainText('until 72 hours before');
  await id(page, `booking-service-${s.service}`).click();
  await id(page, `booking-day-${dubaiDate(1)}`).click();
  await id(page, 'booking-time-12:00').click();
  await expect(id(page, 'booking-good-to-know')).toHaveText('Free to book. You pay at the salon.');
});

test('a link with a service from the salon shows only that, with Change', async ({ page, mode }) => {
  const s = await salon7(mode);
  await page.setViewportSize(PHONE);
  await page.goto(`/b/${s.slug}?s=${s.serviceId.slice(0, 8)}&w=${s.saraId.slice(0, 8)}`);
  await ready(page);
  await expect(id(page, 'booking-chosen')).toContainText(s.service);
  await expect(page.locator('[data-testid^="booking-service-"]')).toHaveCount(0);
  if (shots) await shoot(page, `booking-link-${mode}-phone`);
  await id(page, 'booking-change-services').click();
  await expect(id(page, `booking-service-${s.service}`)).toHaveAttribute('aria-checked', 'true');
});

test('seven languages fit a phone, and the page has its own language button', async ({ page, mode }) => {
  test.setTimeout(240_000);
  const s = await salon7(mode);
  ok(await admin.from('branches').update({ address: 'Shop 4, Al Barsha 1, Dubai' }).eq('id', s.owner.branchId).select('id'));
  await page.setViewportSize(PHONE);
  await page.goto(`/b/${s.slug}`);
  await ready(page);
  await id(page, 'language-button').click();
  await page.getByText('العربية').filter({ visible: true }).first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  for (const lang of ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt']) {
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.goto(`/b/${s.slug}`);
    await ready(page);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${lang} ${width}`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize(PHONE);
    if (shots) {
      await shoot(page, `booking-${mode}-phone-${lang}`);
      await id(page, 'booking-staff-any').scrollIntoViewIfNeeded();
      await shoot(page, `booking-who-${mode}-phone-${lang}`);
    }
  }
  if (shots) {
    await page.evaluate(() => localStorage.setItem('settings.language', 'en'));
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`/b/${s.slug}`);
    await ready(page);
    await shoot(page, `booking-${mode}-computer`);
  }
});

const COMPUTER = { width: 1280, height: 860 };
const boxOf = async (page: Page, name: string) => (await id(page, name).first().boundingBox())!;

test('a computer: services at the start, person to Book beside them, in the middle; the salon type’s colour; boxes that can be seen', async ({ page, mode }) => {
  const s = await salon7(mode);
  await page.setViewportSize(COMPUTER);
  await page.goto(`/b/${s.slug}`);
  await ready(page);
  // Four days above and three below, straight under each other (owner, 30 Dec 2026).
  const days = await page.locator('[data-testid^="booking-day-"]').evaluateAll((all) => all.map((d) => d.getBoundingClientRect()).map((b) => ({ x: Math.round(b.x), y: Math.round(b.y) })));
  expect(days.map((d) => days.filter((o) => o.y === d.y).length)).toEqual([4, 4, 4, 4, 3, 3, 3]);
  expect(days.slice(4).map((d) => d.x)).toEqual(days.slice(0, 3).map((d) => d.x));
  const [what, when, foot, who] = await Promise.all(['booking-what', 'booking-when-side', 'booking-foot', 'booking-staff-any'].map((n) => boxOf(page, n)));
  expect(what!.x + what!.width).toBeLessThan(when!.x);
  expect(Math.abs(what!.x - (COMPUTER.width - when!.x - when!.width))).toBeLessThanOrEqual(16);
  expect(who!.x).toBeGreaterThanOrEqual(when!.x);
  expect(foot!.x).toBeGreaterThanOrEqual(when!.x);
  await expect(id(page, 'booking-foot').getByTestId('booking-submit')).toBeVisible();

  // The empty box has a line three times as clear as its white card.
  const service = id(page, `booking-service-${s.service}`);
  await expect(service).toHaveCSS('background-color', cssColour(M.white));
  const line = await id(page, `tick-booking-service-${s.service}`).evaluate((el) => getComputedStyle(el).borderTopColor.match(/\d+/g)!.map(Number));
  const light = line.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  expect(1.05 / (0.2126 * light[0]! + 0.7152 * light[1]! + 0.0722 * light[2]! + 0.05)).toBeGreaterThanOrEqual(3);

  await service.click();
  await id(page, 'booking-staff-Sara').click();
  await id(page, `booking-day-${dubaiDate(2)}`).click();
  await id(page, 'booking-time-12:00').click();
  await expect(id(page, 'booking-when')).toContainText('Sara');
  if (shots) await shoot(page, `booking-computer-chosen-${mode}`);
  await visitorDetails(page, 'Rana Booker');
  // A ladies' salon: its own rose on the button.
  await expect(id(page, 'booking-submit')).toHaveCSS('background-color', mode === 'ladies' ? cssColour(M['ladies-accent']) : /rgb/);
  if (shots) await id(page, 'booking-foot').scrollIntoViewIfNeeded().then(() => shoot(page, `booking-computer-foot-${mode}`));
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-booking-status')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your Booking' }).first()).toBeVisible();
  if (shots) {
    await page.waitForTimeout(700);
    await shoot(page, `my-booking-${mode}-computer`);
    await page.setViewportSize(PHONE);
    await shoot(page, `my-booking-${mode}-phone`);
  }
  for (const width of [768, 900, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/b/${s.slug}`);
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), String(width)).toBeLessThanOrEqual(0);
    const card = await boxOf(page, 'booking-salon');
    const end = width < 900 ? card : await boxOf(page, 'booking-when-side');
    expect(Math.abs(card.x - (width - end.x - end.width)), `in the middle at ${width}`).toBeLessThanOrEqual(24);
    if (shots && width === 768) await shoot(page, `booking-${mode}-tablet`);
  }
});

test('groups and pets have the same two columns', async ({ page, mode }) => {
  await page.setViewportSize(COMPUTER);
  if (mode === 'ladies') {
    const s = await salon7(mode, { groups_on: true });
    await page.goto(`/b/${s.slug}`);
    await ready(page);
    await id(page, 'booking-who-group').click();
    await expect(id(page, 'group-add-guest')).toBeVisible();
  } else {
    const { slug } = await withVan(await petSalon());
    await page.goto(`/b/${slug}`);
    await ready(page);
  }
  const [what, when] = [await boxOf(page, 'booking-what'), await boxOf(page, 'booking-when-side')];
  expect(what.x + what.width).toBeLessThan(when.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  if (shots) await shoot(page, `booking-${mode === 'ladies' ? 'group' : 'pets'}-computer`);
});
