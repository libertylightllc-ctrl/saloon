/** Screen actions shared by the flows. testIDs render as data-testid on web. */
import { expect, type Page } from '@playwright/test';

import type { Mode, SalonMode } from './api';
import { THEME } from './fixtures';

/**
 * Screens under the current one stay mounted on web: stacked screens are hidden, inactive tabs are
 * aria-hidden. Only what the person can actually see and reach counts.
 */
const LIVE = ':not([aria-hidden="true"] *)';
export const id = (page: Page, testId: string) =>
  page.locator(`[data-testid="${testId}"]${LIVE}`).filter({ visible: true });
export const idStarts = (page: Page, prefix: string) =>
  page.locator(`[data-testid^="${prefix}"]${LIVE}`).filter({ visible: true });
export const text = (page: Page, value: string | RegExp, exact = false) =>
  page.getByText(value, { exact }).and(page.locator(`*${LIVE}`)).filter({ visible: true });
/** A phone's calendar: the button of the person whose column shows, and picking another one. */
export const shownPerson = (page: Page) => page.locator(`[data-testid^="calendar-who-"][aria-pressed="true"]${LIVE}`).filter({ visible: true });
export async function pickPerson(page: Page, name: string) {
  await idStarts(page, 'calendar-who-').filter({ hasText: name }).click();
  await expect(shownPerson(page)).toContainText(name);
}
export const field = (page: Page, name: string) => id(page, `field-${name}`);

/**
 * Fresh device that picked its salon type on the website (scripts/site/client.js keeps it for the app; 58-website-pages
 * checks that), at the sign-in: the page is opened again after the type is written, as the app reads it as it starts.
 */
export async function chooseType(page: Page, mode: SalonMode) {
  await page.goto('/sign-in');
  await expect(id(page, 'sign-in-submit')).toBeVisible();
  await page.evaluate((type) => localStorage.setItem('device.salonType', type), mode);
  await page.goto('/sign-in');
  await expect(id(page, 'sign-in-submit')).toBeVisible();
}

export async function signInOwner(page: Page, email: string, password: string) {
  await id(page, 'sign-in-as-owner').click();
  await field(page, 'email').fill(email);
  await field(page, 'password').fill(password);
  await id(page, 'sign-in-submit').click();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
}

export async function signInStaff(page: Page, code: string, username: string, password: string) {
  await id(page, 'sign-in-as-staff').click();
  await field(page, 'salonCode').fill(code);
  await field(page, 'username').fill(username);
  await field(page, 'password').fill(password);
  await id(page, 'sign-in-submit').click();
  await expect(id(page, 'tab-index')).toBeVisible({ timeout: 30_000 });
}

/** A new device that picked `deviceMode` on the website, then signs in. */
export async function ownerOn(page: Page, deviceMode: SalonMode, email: string, password: string) {
  await chooseType(page, deviceMode);
  await signInOwner(page, email, password);
}

export async function staffOn(page: Page, deviceMode: SalonMode, code: string, username: string, password: string) {
  await chooseType(page, deviceMode);
  await signInStaff(page, code, username, password);
}

/** The header's back button. */
export async function back(page: Page) {
  await page.getByRole('button', { name: 'Back' }).filter({ visible: true }).first().click();
}

export async function tab(page: Page, name: 'index' | 'queue' | 'sale' | 'customers' | 'pay' | 'more') {
  await id(page, `tab-${name}`).click();
  if (name === 'queue') await queueView(page, 'list');
}

/**
 * Queue's List | Calendar switch (bookings release 1, 15 Dec 2026). Women's and wellness salons open on the Calendar
 * until a login picks List; the flows written for the list pick it first (the choice stays for that login on that
 * browser), and 98-bookings-release1 covers the calendar itself.
 */
export async function queueView(page: Page, view: 'list' | 'calendar') {
  await id(page, `queue-view-${view}`).click();
  await expect(id(page, view === 'list' ? 'queue-view-list' : 'queue-calendar')).toBeVisible();
}

/** Home shows one thing to do at a time (owner, 30 Dec 2026), in this order: the ones before `card` are put off with Not Now. */
const HOME_CARDS = { 'home-setup': 'home-setup-not-now', 'home-hours-missing': 'home-hours-missing-not-now', 'home-alerts-card': 'home-alerts-not-now', 'home-prepaid-tip': 'home-prepaid-tip-not-now' };
export async function homeCard(page: Page, card: keyof typeof HOME_CARDS) {
  const wanted = id(page, card);
  await expect(async () => {
    for (const [other, notNow] of Object.entries(HOME_CARDS)) {
      if (other === card) break;
      if (await id(page, other).isVisible()) await id(page, notNow).click({ timeout: 3_000 });
    }
    await expect(wanted).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 40_000 });
  return wanted;
}

/** Opens a tab of the Console. The row moves while the numbers beside "Alerts" and "Support" load, so a tap can miss: again then. */
export async function consoleTab(page: Page, tab: string) {
  await expect(async () => {
    await id(page, `console-tab-${tab}`).click({ timeout: 5_000 });
    await expect(id(page, `console-tab-${tab}`)).toHaveAttribute('aria-selected', 'true', { timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

/** The tabs this role can see, in order. */
export async function visibleTabs(page: Page): Promise<string[]> {
  const tabs = page.locator('[data-testid^="tab-"]');
  await expect(tabs.first()).toBeVisible();
  return tabs.evaluateAll((els) =>
    els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => e.getAttribute('data-testid')!.slice(4)),
  );
}

/** The selected tab's label is drawn in the theme's primary text colour. */
export async function expectTheme(page: Page, mode: Mode) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const tab = document.querySelector('[role="tab"][aria-selected="true"][data-testid^="tab-"]');
          if (!tab) return null;
          const colours = [...tab.querySelectorAll('*')].map((el) => getComputedStyle(el).color);
          return colours;
        }),
      { timeout: 10_000 },
    )
    .toContain(THEME[mode].primaryText);
}

/** Money as the app prints it: "AED 25.00" → 2500. */
export function minor(text: string | null): number {
  const digits = (text ?? '').replace(/[^\d.-]/g, '');
  return Math.round(Number(digits) * 100);
}

export async function moneyOf(page: Page, testId: string): Promise<number> {
  return minor(await id(page, testId).innerText());
}

/** Saved for review under e2e-results/shots/. */
export async function snap(page: Page, name: string, mode: Mode) {
  await page.screenshot({ path: `e2e-results/shots/${mode}-${name}.png` });
}

/** Waits until the amount shown under `testId` equals `expected` (minor units). */
export async function expectMoney(page: Page, testId: string, expected: number, timeout = 15_000) {
  await expect.poll(() => moneyOf(page, testId).catch(() => NaN), { timeout }).toBe(expected);
}

/** The text of the last printout (receipt, report, bill PDF) the page sent to the printer (src/lib/exportFile.ts). */
export function printedText(page: Page): Promise<string> {
  return page.evaluate(
    () => (document.querySelector('[data-printout]')?.shadowRoot?.querySelector('.printout') as HTMLElement | null)?.innerText ?? '',
  );
}

/**
 * Picks `date` (yyyy-MM-dd) on a calendar date field (src/ui/DateField.tsx) whose calendar opens on `from`'s month
 * (its date, or today for an empty field): the year by its chips, then the month, then the day.
 */
export async function pickDate(page: Page, testId: string, date: string, from: string) {
  await id(page, testId).click();
  const [y, m] = date.split('-').map(Number) as [number, number];
  let [year, month] = from.split('-').map(Number) as [number, number];
  while (year !== y) {
    year += Math.max(-2, Math.min(2, y - year));
    await id(page, `${testId}-year-${year}`).click();
  }
  const calendar = id(page, `${testId}-calendar`);
  for (; month !== m; month += m > month ? 1 : -1) {
    await calendar.getByRole('button', { name: m > month ? 'Next month' : 'Previous month' }).click();
  }
  await id(page, `${testId}-day-${date}`).click();
}

/**
 * Approve the month's payroll. Before the month's last day the owner approves early, with a reason (owner's brief
 * A10, 24 Nov 2026); from the last day, straight away.
 */
export async function approvePayroll(page: Page) {
  const early = id(page, 'payroll-approve-early');
  await expect(early.or(id(page, 'payroll-approve'))).toBeVisible();
  if (await early.count()) {
    await early.click();
    await id(page, 'payroll-early-reason').fill('Checked before the month ends');
  }
  await id(page, 'payroll-approve').click();
}

const ON_SETTINGS = ['branch', 'homeService', 'petSettings', 'controls', 'leaveTypes', 'branches', 'bringData', 'backup', 'plan', 'admin'];
const ON_ACCOUNT = ['language', 'refresh', 'notifications', 'add-to-phone', 'pin', 'support', 'privacy', 'terms', 'delete-account', 'profile'];

/** Opens the page of More that holds this row: Settings, Your Account, or More itself (redesign, step 3). */
export async function moreHolds(page: Page, key: string) {
  const via = ON_SETTINGS.includes(key) ? 'settings' : ON_ACCOUNT.includes(key) ? 'account' : null;
  if (via) await id(page, `more-${via}`).click();
}

/** Taps a row of More, through Settings or Your Account where it lives there. */
export async function openMore(page: Page, key: string) {
  await moreHolds(page, key);
  await id(page, `more-${key}`).click();
}

/** Your Account → Language; then More again, in the new language. */
export async function pickLanguage(page: Page, name: string, dir: 'ltr' | 'rtl' = 'rtl') {
  await openMore(page, 'language');
  await page.getByRole('button', { name }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', dir);
  await page.goto('/more');
}

/** At checkout the discount, the tip and the gift card open from a chip (redesign, step 3): opens it and gives the field. */
export async function extra(page: Page, name: 'discount' | 'tip' | 'gift-card') {
  const box = id(page, name === 'gift-card' ? 'gift-card-code' : name);
  if ((await box.count()) === 0) await id(page, `add-${name}`).click();
  await expect(box).toBeVisible();
  return box;
}

/** On a customer's page: "Packages, Memberships And Booking Rules" open, with the booking link and the flags under it. */
export async function customerRules(page: Page) {
  const fold = id(page, 'customer-selling');
  await expect(fold).toBeVisible({ timeout: 30_000 });
  await expect(id(page, 'customer-visits')).toBeVisible();
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
}

/** Big choices in a form: the first six show, the others behind "All 18" (redesign, step 4). */
export async function pickTile(page: Page, tile: string, all: 'expense-categories' | 'service-categories') {
  const more = id(page, `${all}-all`);
  await expect(id(page, tile).or(more).first()).toBeVisible();
  if ((await id(page, tile).count()) === 0) await more.click();
  await id(page, tile).click();
}

/** A colour of the look ("#A8345F") as the browser gives it back ("rgb(168, 52, 95)"). */
export const cssColour = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
