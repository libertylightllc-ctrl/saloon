/**
 * The website's pages about one kind of salon (owner, 29 Dec 2026): each is real HTML with its own title, words, picture
 * and questions; robots.txt, the sitemap and llms.txt list every one of them (and only the real ones); "Try It Free"
 * picks the salon type; and "Sign In" is at the top on a phone, in every language.
 */
import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { expect, test } from './support/fixtures';
import { plansApi } from './support/plansApi';

const PAGES = [
  ['/pet-grooming-software', 'Every Pet, Every Groom, In One App.', 'pets'],
  ['/barbershop-software', 'Less Shouting Names, More Cutting Hair.', 'gents'],
  ['/beauty-salon-software', 'A Full Day Of Clients, Calmly Run.', 'ladies'],
  ['/unisex-salon-software', 'Men, Women, One Busy Salon.', 'unisex'],
  ['/spa-and-nail-salon-software', 'Rooms, Therapists And Time, In Balance.', 'wellness'],
  ['/salon-software-uae', 'Salon Software For The UAE', null],
] as const;

let dist = '';
let server: ChildProcess | null = null;
let api: Server;
let site = '';
let built = '';

test.beforeAll(async ({}, info) => {
  dist = mkdtempSync(join(tmpdir(), 'saloqo-topics-'));
  writeFileSync(
    join(dist, 'index.html'),
    '<!doctype html><title>app</title><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" /><link rel="manifest" href="/manifest.webmanifest" /><meta name="apple-mobile-web-app-title" content="Saloqo" /><p id="app">the app</p>',
  );
  // The stand-in price list of test 100: Starter, Advanced and Team on sale, as on live.
  const prices = 8930 + info.workerIndex;
  api = await plansApi(prices);
  const env = { ...process.env, EXPO_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${prices}`, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'stand-in' };
  built = (await promisify(execFile)('sh', ['-c', `node scripts/site/build.mjs "${dist}" 2>&1`], { env, maxBuffer: 1e7 })).stdout;
  const port = 8330 + info.workerIndex;
  site = `http://127.0.0.1:${port}`;
  server = spawn('node', ['scripts/serve-web.mjs', String(port), dist], { stdio: 'pipe' });
  await new Promise<void>((done) => server!.stdout!.once('data', () => done()));
});

test.afterAll(() => {
  server?.kill();
  api?.close();
  rmSync(dist, { recursive: true, force: true });
});

test('each page has its own words and is open to search engines', async ({ request }) => {
  expect(built, 'a picture is missing').not.toContain('no picture');
  const robots = await (await request.get(`${site}/robots.txt`)).text();
  const sitemap = await (await request.get(`${site}/sitemap.xml`)).text();
  const guide = await (await request.get(`${site}/llms.txt`)).text();
  const home = await (await request.get(`${site}/`)).text();
  const seen = { titles: new Set<string>(), descriptions: new Set<string>(), sentences: new Map<string, string>() };
  for (const [path, title] of PAGES) {
    const response = await request.get(`${site}${path}`, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html, path).toContain(`id="hero-title">${title}</h1>`);
    expect(html.match(/<h1/g), path).toHaveLength(1);
    expect(html).toContain(`<link rel="canonical" href="https://www.saloqo.com${path}">`);
    expect(html, 'English only: no other language versions').not.toContain('rel="alternate" hreflang');
    expect(html).not.toContain('noindex');
    expect(html).toContain('"@type":"FAQPage"');
    // Every address that leads to a part of the home page says so.
    expect(html).not.toMatch(/href="#(types|features|pricing)"/);
    const phones = html.match(/<div class="phone"[^>]*><img src="([^"?]+)/g) ?? [];
    expect(phones.length, path).toBeGreaterThanOrEqual(3);
    for (const phone of phones) expect((await request.get(`${site}${/src="(.+)$/.exec(phone)![1]}`)).status()).toBe(200);
    // The price part: the home page's own figures, once (client.js fills in the visitor's country), and no commission.
    expect(html).toContain('No commission on bookings');
    const part = /<div class="topic-prices">(.*?)<\/div><\/div>/s.exec(html)?.[1] ?? '';
    const figures = [...part.matchAll(/<bdi data-fig="(\w+\.m)">([^<]+)<\/bdi>/g)].map((m) => [m[1]!, m[2]!] as const);
    expect(figures.map(([plan]) => plan), path).toEqual(['starter.m', 'advanced.m', 'team.m']);
    for (const [plan, figure] of figures) expect(home, figure).toContain(`<bdi class="amt" data-fig="${plan}">${figure}</bdi>`);
    // The UAE page says it in dirhams too, from the dollars at the fixed rate; no other page does.
    const dirhams = [...part.matchAll(/about <span[^>]*>AED\u00a0(\d+)<\/span> a month/g)].map((m) => Number(m[1]));
    const expected = figures.map(([, f]) => Math.round(Number(f.replace(/[^\d.]/g, '')) * 3.6725));
    expect(dirhams, path).toEqual(path === '/salon-software-uae' ? expected : []);
    seen.titles.add(/<title>([^<]+)/.exec(html)![1]!);
    seen.descriptions.add(/name="description" content="([^"]+)/.exec(html)![1]!);
    // Its own text: no paragraph of a feature row is on two pages.
    for (const [, words] of html.matchAll(/<p class="t-lead">([^<]+)<\/p>/g)) {
      expect(seen.sentences.get(words!) ?? path, words).toBe(path);
      seen.sentences.set(words!, path);
    }
    expect(robots.split('\n'), path).toContain(`Allow: ${path}$`);
    expect(sitemap).toContain(`<loc>https://www.saloqo.com${path}</loc>`);
    expect(guide).toContain(`https://www.saloqo.com${path}`);
    expect(home).toContain(`href="${path}"`);
  }
  // The UAE page says that Saloqo is for every country, with the way to the home page (owner, 30 Dec 2026).
  const uae = await (await request.get(`${site}/salon-software-uae`)).text();
  expect(uae).toContain('<a href="/">Saloqo works in every country. This page shows what it does for salons in the UAE.</a>');
  expect(uae).toContain('<title>Salon Software For The UAE | Saloqo</title>');
  for (const [path] of PAGES) expect((await (await request.get(`${site}${path}`)).text()).replace(/https:\/\/wa\.me\/[^"\\]*/g, ''), path).not.toMatch(/Built In Dubai|pilot/i);
  expect(seen.titles.size).toBe(PAGES.length);
  expect(seen.descriptions.size).toBe(PAGES.length);
  // Everything in the sitemap may be read: an address robots.txt keeps closed would never reach Google.
  const allowed = robots.split('\n').filter((l) => l.startsWith('Allow: ')).map((l) => l.slice(7));
  for (const [, path] of sitemap.matchAll(/<loc>https:\/\/www\.saloqo\.com([^<]*)<\/loc>/g)) {
    expect(allowed.some((a) => (a.endsWith('$') ? a.slice(0, -1) === path : path!.startsWith(a))), path).toBe(true);
  }
  expect((await request.get(`${site}/tattoo-software`)).status()).toBe(404);
  for (const path of ['/privacy', '/terms']) expect(await (await request.get(`${site}${path}`)).text()).not.toContain('22 Oct 2026');
});

test('"Try It Free" picks the salon type, and a visitor keeps the page in any language', async ({ browser }) => {
  for (const [path, , type] of PAGES) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: 'ar-AE' });
    const page = await context.newPage();
    await page.goto(`${site}${path}`);
    expect(new URL(page.url()).pathname).toBe(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
    await page.locator('.topic-hero .btn').first().click();
    await page.waitForURL(type ? '**/sign-up' : (url) => url.hash === '#types');
    if (type) expect(await page.evaluate(() => localStorage.getItem('device.salonType'))).toBe(type);
    await context.close();
  }
});

test('"Sign In" is at the top on a phone, in every language', async ({ page }) => {
  for (const width of [320, 344, 360, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const path of ['/site/en.html', '/ar', '/hi', '/ur', '/es', '/fr', '/pt', '/pet-grooming-software']) {
      await page.goto(`${site}${path}`);
      const link = page.locator('.site-header .signin');
      await expect(link, `${width} ${path}`).toBeVisible();
      expect(await link.getAttribute('href')).toBe('/sign-in');
      const parts = await page.locator('.site-header').evaluate((header) =>
        ['.brand', '.signin', '.header-actions .btn', 'details.menu'].map((s) => {
          const r = header.querySelector(s)!.getBoundingClientRect();
          return [r.left, r.right] as const;
        }).sort((a, b) => a[0] - b[0]),
      );
      expect(parts[0]![0], `${width} ${path}`).toBeGreaterThanOrEqual(0);
      expect(parts.at(-1)![1], `${width} ${path}`).toBeLessThanOrEqual(width);
      for (let i = 1; i < parts.length; i += 1) expect(parts[i]![0], `${width} ${path}: parts on top of each other`).toBeGreaterThanOrEqual(parts[i - 1]![1] - 0.5);
    }
  }
});

// Review pictures, only when asked for (E2E_SHOTS=1): each page whole, on a phone and on a computer.
test('pictures', async ({ browser, mode }) => {
  test.skip(!process.env.E2E_SHOTS || mode !== 'ladies', 'pictures only on request, once');
  test.setTimeout(180_000);
  for (const [size, width, height] of [['phone', 390, 844], ['computer', 1280, 860]] as const) {
    const page = await (await browser.newContext({ viewport: { width, height }, locale: 'en-US' })).newPage();
    for (const [path] of PAGES) {
      await page.goto(`${site}${path}`);
      // The pictures further down load when somebody scrolls to them.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo({ top: y, behavior: 'instant' });
          await new Promise((next) => setTimeout(next, 60));
        }
        await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
        window.scrollTo({ top: 0, behavior: 'instant' });
      });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `e2e-results/shots/google${path.replace('/', '-')}-${size}.png`, fullPage: true });
    }
  }
});
