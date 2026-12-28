/**
 * What opens on top of a page, what goes on paper, and the website (owner's layout brief, 28 Dec 2026, C9 and C10): the
 * same check as 143-every-page-fits. The first part presses every button of a page, one after the other, and looks at
 * each window that opens; a printout is read as it is given to the printer.
 */
import type { Browser, Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { fullPets, fullSalon, type FullSalon } from './support/fullSalon';
import { layoutFaults } from './support/layoutCheck';
import { useSite } from './support/site';
import { ownerOn } from './support/ui';

const LANGS = ['en', 'ar', 'ur', 'hi', 'es', 'fr', 'pt'] as const;
const site = useSite(8470);
/** Leaves the page or the salon, or is looked at by its own page's test. */
const NOT = /^(tab-|nav-|rail-|side-|scroll-|menu-|legal-)|sign-?out|logout|delete-account|language/;
const kind = (id: string) => id.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '*').replace(/\d{4}-\d{2}-\d{2}/g, '#').replace(/-\d+$/, '-#');

/** What was given to the printer, on its own paper: a roll, or a sheet of A4. */
async function paper(browser: Browser, page: Page, what: string, found: string[]): Promise<boolean> {
  const print = await page.evaluate(() => {
    const host = document.querySelector('[data-printout]');
    const box = host?.shadowRoot;
    const out = box ? { html: box.innerHTML, paper: box.querySelector('.printout')?.getAttribute('data-paper') ?? '' } : null;
    host?.remove();
    return out;
  });
  if (!print) return false;
  const width = print.paper.startsWith('58') ? 219 : print.paper.startsWith('80') ? 302 : 720;
  const sheet = await browser.newPage({ viewport: { width, height: 1000 } });
  await sheet.setContent(`<!doctype html><body style="margin:0">${print.html}</body>`);
  found.push(...(await layoutFaults(sheet)).map((f) => `${what}, on paper (${width}): ${f}`));
  await sheet.close();
  return true;
}

async function lookAt(page: Page, what: string, found: string[]) {
  for (const width of [390, 320, 1280]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    let faults: string[] = [];
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(i ? 250 : 320);
      faults = await layoutFaults(page);
      if (faults.length === 0) break;
    }
    found.push(...faults.map((f) => `${what} at ${width}: ${f}`));
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function settled(page: Page) {
  await page.waitForLoadState('domcontentloaded');
  let before = '';
  await expect.poll(async () => {
    const now = await page.evaluate(() => (document.fonts.status === 'loaded' ? document.body.innerText.trim() : ''));
    const still = now.length > 20 && now === before;
    before = now;
    return still;
  }, { timeout: 30_000, intervals: [350] }).toBe(true);
}

/** Presses each kind of button of each page and looks at what opens. Returns the names of the windows seen. */
async function press(browser: Browser, page: Page, lang: string, pages: readonly string[]): Promise<{ found: string[]; seen: string[] }> {
  const found: string[] = [];
  const seen: string[] = [];
  await page.addInitScript(() => {
    window.open = () => null;
    window.print = () => undefined;
  });
  await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
  for (const path of pages) {
    await page.goto(path);
    await settled(page);
    const ids = await page
      .locator('button[data-testid], [role="button"][data-testid]')
      .filter({ visible: true })
      .evaluateAll((els) => els.filter((e) => e.getAttribute('aria-disabled') !== 'true' && !e.closest('[aria-hidden="true"]')).map((e) => e.getAttribute('data-testid')!));
    const once = new Map(ids.filter((id) => !NOT.test(id)).map((id) => [kind(id), id]));
    for (const [name, id] of once) {
      const button = page.getByTestId(id).filter({ visible: true }).first();
      if (!(await button.count())) continue;
      const at = page.url();
      await button.click({ timeout: 2_000, noWaitAfter: true }).catch(() => undefined);
      await page.waitForTimeout(350);
      const what = `${lang} ${path} ${name}`;
      if (await paper(browser, page, what, found)) seen.push(`${name} (paper)`);
      if (await page.locator('[role="dialog"]').filter({ visible: true }).count()) {
        seen.push(name);
        await lookAt(page, what, found);
      }
      // A clean page for the next button.
      if (page.url() !== at || (await page.locator('[role="dialog"]').filter({ visible: true }).count())) {
        await page.goto(path);
        await settled(page);
      }
    }
  }
  console.log(`SEEN ${lang} ${JSON.stringify(seen)}`);
  if (found.length) console.log(`FAULTS ${JSON.stringify(found)}`);
  return { found, seen };
}

/** The pages with windows of their own, in parts of about the same length. */
const pagesOf = (s: FullSalon): string[][] => [
  ['/', '/queue', '/sale', `/sales/${s.sale}`, `/expenses/${s.expense}`, `/purchases/${s.bill}`, '/cash-closing'],
  ['/customers', `/customers/${s.customer}`, '/gift-cards', '/waitlist', '/deliveries', '/appointment/new?kind=booking', '/expenses/new', '/purchases/new'],
  ['/services', `/services/form?id=${s.service}`, '/inventory', `/inventory/${s.item}`, '/staff', `/staff/${s.person}`, '/attendance', '/leave', '/compliance', '/hours'],
  ['/payroll', '/accounts', '/approvals', '/settings/booking-rules', '/settings/branch', '/settings/branches', '/settings/controls', '/settings/loyalty', '/settings/memberships', '/settings/packages', '/settings/team', '/profile', '/plan'],
];

for (const lang of LANGS) {
  for (const part of [0, 1, 2, 3]) {
    test(`windows on top of a page, part ${part + 1}: ${lang}`, async ({ page, mode, browser }) => {
      test.setTimeout(900_000);
      const s = await fullSalon(mode);
      await ownerOn(page, mode, s.owner.email, s.owner.password);
      const { found, seen } = await press(browser, page, lang, pagesOf(s)[part]!);
      expect(seen.length).toBeGreaterThan(2);
      expect(found, found.join('\n')).toEqual([]);
    });
  }

  test(`windows in a pet salon: ${lang}`, async ({ page, mode, browser }) => {
    test.skip(mode !== 'gents', 'one look');
    test.setTimeout(900_000);
    const s = await fullPets();
    await ownerOn(page, 'pets', s.owner.email, s.owner.password);
    const { found, seen } = await press(browser, page, lang, ['/queue', `/customers/${s.customer}`, '/pets-due', '/settings/pets']);
    expect(seen.length).toBeGreaterThan(0);
    expect(found, found.join('\n')).toEqual([]);
  });

  test(`every report on paper: ${lang}`, async ({ page, mode, browser }) => {
    test.setTimeout(420_000);
    const s = await fullSalon(mode);
    await ownerOn(page, mode, s.owner.email, s.owner.password);
    await page.addInitScript(() => { window.print = () => undefined; });
    await page.evaluate((l) => localStorage.setItem('settings.language', l), lang);
    await page.goto('/reports');
    await settled(page);
    const tabs = await page.locator('[role="tab"][data-testid]').filter({ visible: true }).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!).filter((n) => !n.startsWith('tab-')));
    const found: string[] = [];
    let papers = 0;
    for (const tab of tabs) {
      await page.getByTestId(tab).filter({ visible: true }).first().click();
      await settled(page);
      const print = page.getByTestId('report-print').filter({ visible: true }).first();
      if (!(await print.count())) continue;
      await print.click();
      await expect(page.locator('[data-printout]')).toHaveCount(1);
      if (await paper(browser, page, `${lang} ${tab}`, found)) papers++;
    }
    if (found.length) console.log(`FAULTS ${JSON.stringify(found)}`);
    expect(papers).toBeGreaterThan(4);
    expect(found, found.join('\n')).toEqual([]);
  });

  test(`the website: ${lang}`, async ({ page, mode }) => {
    test.skip(mode !== 'gents', 'one look');
    const found: string[] = [];
    await page.goto(`${site()}/${lang === 'en' ? '' : lang}`);
    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      found.push(...(await layoutFaults(page)).map((f) => `site ${lang} at ${width}: ${f}`));
    }
    if (found.length) console.log(`FAULTS ${JSON.stringify(found)}`);
    expect(found, found.join('\n')).toEqual([]);
  });
}
