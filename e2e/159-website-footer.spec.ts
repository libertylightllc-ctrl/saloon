/**
 * The website's footer (owner, 31 Dec 2026), the same on every page: who Saloqo is for, four big ways to talk to us, a
 * card for each kind of salon, two short lists, the languages and the company; easy to read and to tap, right to left in
 * Arabic and Urdu, and never a word under the round WhatsApp button.
 */
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { expect, test } from './support/fixtures';
import { plansApi } from './support/plansApi';

const HOMES = ['/site/en.html', '/ar', '/hi', '/ur', '/es', '/fr', '/pt'];
const TOPICS = ['/barbershop-software', '/beauty-salon-software', '/spa-and-nail-salon-software', '/pet-grooming-software', '/salon-software-uae'];
const COMPANY = { company_name: 'Cedar Labs FZ-LLC', company_name_ar: '', company_authority: '', support_email: '' };

let dist = '';
let server: ChildProcess | null = null;
let api: Server;
let site = '';

test.beforeAll(async ({}, info) => {
  dist = mkdtempSync(join(tmpdir(), 'saloqo-footer-'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>app</title><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" /><link rel="manifest" href="/manifest.webmanifest" /><meta name="apple-mobile-web-app-title" content="Saloqo" /><p id="app">the app</p>');
  const prices = 8950 + info.workerIndex;
  api = await plansApi(prices, { site_contact: { whatsapp_number: '+971500000001', whatsapp_message: 'Hello' }, site_company: COMPANY });
  const env = { ...process.env, EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${prices}`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'stand-in' };
  await promisify(execFile)('node', ['scripts/site/build.mjs', dist], { env, maxBuffer: 1e7 });
  const port = 8360 + info.workerIndex;
  site = `http://127.0.0.1:${port}`;
  server = spawn('node', ['scripts/serve-web.mjs', String(port), dist], { stdio: 'pipe' });
  await new Promise<void>((done) => server!.stdout!.once('data', () => done()));
});

test.afterAll(() => {
  server?.kill();
  api?.close();
  rmSync(dist, { recursive: true, force: true });
});

test('the same footer on every page: the four buttons, the five cards and the lists lead to the right places', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [...HOMES, ...TOPICS, '/lower-prices']) {
    await page.goto(`${site}${path}`);
    const footer = page.locator('footer.footer');
    await expect(footer, path).toHaveCount(1);
    await expect(footer.locator('.talk')).toHaveCount(4);
    const talk = await footer.locator('.talk').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
    expect(talk[0], path).toMatch(/^https:\/\/wa\.me\/971500000001\?text=/);
    expect(talk.slice(1), path).toEqual(['https://www.instagram.com/saloqosq', 'https://www.facebook.com/saloqo', 'mailto:hello@saloqo.com']);
    expect(await footer.locator('.kind').evaluateAll((all) => all.map((a) => a.getAttribute('href'))), path).toEqual(TOPICS);
    for (const href of ['/contact', '/privacy', '/terms', '/sign-in']) await expect(footer.locator(`a[href="${href}"]`), `${path} ${href}`).toHaveCount(1);
    for (const part of ['features', 'pricing', 'faq']) await expect(footer.locator(`.foot-list a[href$="#${part}"]`), `${path} ${part}`).toHaveCount(1);
    await expect(footer.locator('.langs a')).toHaveCount(7);
    await expect(footer.locator('[data-company-line]')).toContainText('Cedar Labs FZ-LLC');
    // The old small lines are gone, and the pages about one kind of salon have no second list of the others.
    await expect(page.locator('.links, .topic-links')).toHaveCount(0);
  }
  // The page you are on is marked.
  await page.goto(`${site}/barbershop-software`);
  await expect(page.locator('.kind[aria-current="page"]')).toHaveAttribute('href', '/barbershop-software');
  await page.goto(`${site}/site/en.html`);
  await expect(page.locator('footer .areas')).toHaveText('For salons, barbershops, spas and pet groomers around the world.');
  await expect(page.locator('footer .made-in')).toHaveText('Made in Dubai, UAE');
  await expect(page.locator('footer .in-english')).toHaveCount(0);
  await expect(page.locator('footer')).not.toContainText('Questions? Write to');
});

test('every size and language: nothing sticks out, big enough to tap and to read, two cards beside each other on a phone and one row on a computer', async ({ page }) => {
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 860]] as const) {
    await page.setViewportSize({ width, height });
    for (const path of [...HOMES, '/barbershop-software']) {
      const at = `${path} at ${width}`;
      await page.goto(`${site}${path}`);
      const found = await page.locator('footer').evaluate((footer) => {
        const box = (e: Element) => e.getBoundingClientRect();
        const out = [...footer.querySelectorAll('*')].filter((e) => box(e).width > 0 && (box(e).left < -0.5 || box(e).right > innerWidth + 0.5)).map((e) => e.outerHTML.slice(0, 80));
        const cut = [...footer.querySelectorAll('.talk,.kind,.say,.foot-list a')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent);
        const low = [...footer.querySelectorAll('.talk,.kind,.foot-list a,.langs a')].filter((e) => box(e).height < 44).map((e) => e.textContent);
        const small = [...footer.querySelectorAll('p,b,span,a,h2')].filter((e) => e.textContent!.trim() && parseFloat(getComputedStyle(e).fontSize) < 14).map((e) => e.textContent);
        const row = (s: string) => new Set([...footer.querySelectorAll(s)].slice(0, 2).map((e) => Math.round(box(e).top))).size;
        const rows = (s: string) => new Set([...footer.querySelectorAll(s)].map((e) => Math.round(box(e).top))).size;
        return { out, cut, low, small, pair: [row('.talk'), row('.kind')], rows: [rows('.talk'), rows('.kind')], wide: document.documentElement.scrollWidth };
      });
      expect(found, at).toMatchObject({ out: [], cut: [], low: [], small: [], pair: [1, 1], rows: width >= 900 ? [1, 1] : [2, 3] });
      expect(found.wide, at).toBeLessThanOrEqual(width);
    }
  }
});

test('the round WhatsApp button goes away over the footer and comes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/site/en.html', '/ar', '/pet-grooming-software']) {
    await page.goto(`${site}${path}`);
    const button = page.locator('a.floating');
    await expect(button, path).toBeVisible();
    await page.locator('footer .company').scrollIntoViewIfNeeded();
    await expect(button, path).toBeHidden();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(button, path).toBeVisible();
  }
});

// Review pictures, only when asked for (E2E_SHOTS=1).
test('pictures', async ({ browser, mode }) => {
  test.skip(!process.env.E2E_SHOTS || mode !== 'ladies', 'pictures only on request, once');
  test.setTimeout(180_000);
  for (const [size, width, height] of [['phone', 390, 844], ['computer', 1366, 860]] as const) {
    const page = await (await browser.newContext({ viewport: { width, height }, locale: 'en-US', deviceScaleFactor: size === 'phone' ? 2 : 1 })).newPage();
    for (const path of [...HOMES, '/barbershop-software']) {
      await page.goto(`${site}${path}`);
      await page.addStyleTag({ content: '.site-header{position:static!important}' });
      const footer = page.locator('footer');
      await footer.scrollIntoViewIfNeeded();
      await page.locator('footer img').evaluateAll((all) => Promise.all(all.map((i) => (i as HTMLImageElement).decode().catch(() => undefined))));
      await page.evaluate(() => document.fonts.ready);
      await footer.screenshot({ path: `e2e-results/shots/footer-${path.replace(/^\/(site\/)?|\.html$/g, '')}-${size}.png` });
    }
  }
});
