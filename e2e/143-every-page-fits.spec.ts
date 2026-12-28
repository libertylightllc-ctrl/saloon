/**
 * Every page of the app, for every login type, in both looks and the pet look, in 7 languages and at 6 widths (owner's
 * layout brief, 28 Dec 2026, C9 and C10): nothing goes on to the side without the arrow, every tab can be reached, no
 * words are cut and no columns touch. The faults themselves are in support/layoutCheck.ts, proved by the first test here.
 */
import type { Page } from '@playwright/test';

import { makePlatformAdmin } from './support/api';
import { expect, test } from './support/fixtures';
import { fullPets, fullSalon, type FullSalon } from './support/fullSalon';
import { layoutFaults } from './support/layoutCheck';
import { ownerOn, staffOn } from './support/ui';

const WIDTHS = [390, 320, 768, 1024, 1280, 1440];
const LANGS = ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt'] as const;
type Lang = (typeof LANGS)[number];

/** Every width on a page that is open; the faults say where. */
async function look(page: Page, what: string, found: string[]) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    let faults: string[] = [];
    // The page may still be settling into its new width.
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(i ? 250 : 180);
      faults = await layoutFaults(page);
      if (faults.length === 0) break;
    }
    found.push(...faults.map((f) => `${what} at ${width}: ${f}`));
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function ready(page: Page) {
  await page.waitForLoadState('domcontentloaded');
  // Loaded: there are words, and they have stopped changing.
  let before = '';
  await expect
    .poll(
      async () => {
        const now = await page.evaluate(() => (document.fonts.status === 'loaded' ? [document, ...[...document.querySelectorAll('iframe')].map((f) => f.contentDocument)].map((d) => d?.body?.innerText.trim() ?? '').join(' ') : ''));
        const still = now.length > 20 && now === before;
        before = now;
        return still;
      },
      { timeout: 30_000, intervals: [500] },
    )
    .toBe(true);
}

async function walk(page: Page, who: string, lang: Lang, pages: readonly string[]) {
  const found: string[] = [];
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const path of pages) {
    await page.goto(path);
    await ready(page);
    await look(page, `${who} ${lang} ${path}`, found);
    // Every tab of the page, one after the other.
    const tabs = page.locator('[role="tab"][data-testid]:not([aria-hidden="true"] *)').filter({ visible: true });
    const names = await tabs.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-selected') !== 'true').map((e) => e.getAttribute('data-testid')!).filter((n) => !n.startsWith('tab-')));
    for (const name of names) {
      const tab = page.getByTestId(name).filter({ visible: true }).first();
      if (!(await tab.count())) continue;
      await tab.click();
      await ready(page);
      await look(page, `${who} ${lang} ${path} ${name}`, found);
    }
  }
  // One line each, so a run tells everything at once.
  if (found.length) console.log(`FAULTS ${JSON.stringify(found)}`);
  expect(found, found.join('\n')).toEqual([]);
}

/** Every page an owner can open, with rows in it. */
const ownerPages = (s: FullSalon): string[][] => [
  ['/', '/queue', '/sale', '/customers', '/more', '/sales', `/sales/${s.sale}`, '/expenses', `/expenses/${s.expense}`, '/expenses/new', '/purchases', `/purchases/${s.bill}`, '/purchases/new', '/cash-closing', `/cash-closing/${s.closedDay}`],
  ['/accounts', '/accounts/close-period', '/payroll', '/payroll/adjustments', '/commission', '/approvals', '/reports'],
  ['/services', '/services/categories', '/services/form', `/services/form?id=${s.service}`, '/inventory', `/inventory/${s.item}`, '/inventory/form', '/inventory/count', '/inventory/opening', '/staff', `/staff/${s.person}`, '/staff/form', '/staff/logins', '/attendance', '/leave', '/compliance', '/compliance/doc'],
  [`/customers/${s.customer}`, '/customers/form', '/gift-cards', '/waitlist', '/waitlist/add', '/appointment/new?kind=booking', '/appointment/new?kind=walk_in', '/appointment/group', '/deliveries', '/deliveries/new', '/home-visits', '/home-visits/pay', '/hours', '/hours/edit', '/hours/holidays', '/help', '/help/calendar', '/support'],
  ['/settings/backup', '/settings/booking-rules', '/settings/branch', '/settings/branches', '/settings/bring-data', '/settings/bring-data/team', '/settings/controls', '/settings/home-service', '/settings/hours', '/settings/leave-types', '/settings/loyalty', '/settings/memberships', '/settings/packages', '/settings/tax-items', '/settings/tax', '/settings/team', '/plan', '/profile', '/notifications', '/notification-settings', '/add-to-phone'],
];
const staffPages = ['/', '/queue', '/sale', '/customers', '/customers/mine', '/pay', '/more', '/attendance', '/leave', '/hours', '/notifications', '/notification-settings', '/profile', '/help'];
const deskPages = ['/', '/queue', '/sale', '/customers', '/more', '/sales', '/cash-closing', '/appointment/new?kind=booking', '/waitlist', '/gift-cards', '/attendance', '/leave', '/deliveries', '/profile'];
const managerPages = ['/', '/more', '/reports?type=closing', '/approvals', '/staff', '/attendance', '/leave', '/payroll', '/accounts', '/inventory', '/compliance', '/settings/booking-rules'];

test('the check itself finds each of the four faults, and passes a page without them', async ({ page, mode }) => {
  test.skip(mode !== 'gents', 'one look');
  const on = async (html: string) => {
    await page.setContent(`<body style="margin:0;font:16px sans-serif;width:390px">${html}</body>`);
    return layoutFaults(page);
  };
  const row = (inside = '', after = '') => `<div style="position:relative"><div style="overflow-x:auto;width:300px"><div style="width:900px">long ${inside}</div></div>${after}</div>`;
  expect(await on('<p>Fine</p>')).toEqual([]);
  expect((await on(row())).join()).toContain('sideways:');
  expect(await on(row('', '<button data-testid="scroll-after">›</button>'))).toEqual([]);
  expect((await on('<div style="width:700px">wide</div>')).join()).toContain('the page is');
  expect((await on('<div style="overflow:hidden;width:200px"><div style="width:600px;display:flex;gap:150px"><b role="tab">One</b><b role="tab">Two</b></div></div>')).join()).toContain('tab:');
  expect((await on('<div style="width:80px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">RED ROSE PET TEST</div>')).join()).toContain('cut:');
  expect((await on('<div style="display:flex"><div>5</div><div>24 Mar 2027</div></div>')).join()).toContain('touch:');
  expect(await on('<div style="display:flex;gap:16px"><div>5</div><div>24 Mar 2027</div></div>')).toEqual([]);
});

for (const lang of LANGS) {
  for (const part of [0, 1, 2, 3, 4]) {
    test(`owner, part ${part + 1}: ${lang}`, async ({ page, mode }) => {
      test.setTimeout(420_000);
      const s = await fullSalon(mode);
      await ownerOn(page, mode, s.owner.email, s.owner.password);
      await walk(page, 'owner', lang, ownerPages(s)[part]!);
    });
  }

  test(`the other login types: ${lang}`, async ({ page, mode, device }) => {
    test.setTimeout(420_000);
    const s = await fullSalon(mode);
    for (const [who, login, pages] of [['stylist', s.stylist, staffPages], ['desk', s.front, deskPages], ['manager', s.manager, managerPages]] as const) {
      const on = who === 'stylist' ? page : await device();
      await staffOn(on, mode, s.owner.code, login.username, login.password);
      await walk(on, who, lang, pages);
    }
  });

  test(`the pages a customer opens, and the first pages: ${lang}`, async ({ page, mode }) => {
    test.setTimeout(420_000);
    const s = await fullSalon(mode);
    await page.goto('/sign-in');
    await walk(page, 'visitor', lang, ['/sign-in', '/sign-up', '/forgot-password', '/contact', '/privacy', '/terms', `/b/${s.slug}?lang=${lang}`, ...s.links.map((l) => `${l}?lang=${lang}`)]);
  });

  test(`a pet salon: ${lang}`, async ({ page, mode }) => {
    test.skip(mode !== 'gents', 'one look');
    test.setTimeout(420_000);
    const s = await fullPets();
    await ownerOn(page, 'pets', s.owner.email, s.owner.password);
    await walk(page, 'pets', lang, ['/', '/queue', '/sale', '/customers', `/customers/${s.customer}`, '/pets-due', '/vaccinations', '/settings/pets', '/appointment/new?kind=booking', '/services', '/reports', `/b/${s.slug}?lang=${lang}`]);
  });
}

test('the Owner Console', async ({ page, mode }) => {
  test.skip(mode !== 'gents', 'one look');
  test.setTimeout(420_000);
  const s = await fullSalon(mode);
  await makePlatformAdmin(s.owner.email);
  await ownerOn(page, mode, s.owner.email, s.owner.password);
  await walk(page, 'console', 'en', ['/console']);
});
