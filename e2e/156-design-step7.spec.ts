/**
 * The new look, step 7 (owner, 29 Dec 2026): the customer's booking page. The salon and the language at the top, a circle for each
 * person, seven days and More Days, what was chosen by the button, and the salon's own limit for a change. With E2E_SHOTS=1 it keeps
 * pictures for the owner.
 */
import type { Page } from '@playwright/test';

import { admin, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { salon7, visitorDetails } from './support/salon7';
import { id } from './support/ui';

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
