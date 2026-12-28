/**
 * "Add to Home Screen" on a customer's private page (B-1 fault, 28 Dec 2026): an iPhone reads the page as the server
 * sends it, before any script, so the right name, title and manifest must be in it from the start. With the app's own
 * ones the icon was called Saloqo and opened the sign-in page. After booking, the private page opens as a new page.
 */
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Page } from '@playwright/test';

import { createOwner, dubaiDate } from './support/api';
import { expect, test } from './support/fixtures';
import { ok } from './support/petSalon';
import { openPage, salon7, visitorDetails } from './support/salon7';
import { id, idStarts } from './support/ui';

const PAGES = JSON.parse(readFileSync('src/config/privatePages.json', 'utf8')) as { path: string; name: string; manifest: string }[];
const LINK = '3f0c1d2e-aaaa-4bbb-8ccc-1234567890ab';

test.describe('what the server sends, without running a script', () => {
  let dist = '';
  let site = '';
  let server: ChildProcess | null = null;
  test.beforeAll(async ({}, info) => {
    // The app's real page (public/index.html), built and served with Vercel's rules.
    dist = mkdtempSync(join(tmpdir(), 'saloqo-private-'));
    for (const name of readdirSync('public')) if (/\.(html|webmanifest)$/.test(name)) copyFileSync(join('public', name), join(dist, name));
    execFileSync('node', ['scripts/site/build.mjs', dist], { stdio: 'pipe' });
    const port = 8390 + info.workerIndex;
    site = `http://127.0.0.1:${port}`;
    server = spawn('node', ['scripts/serve-web.mjs', String(port), dist], { stdio: 'pipe' });
    await new Promise<void>((done, fail) => {
      server!.stdout!.once('data', () => done());
      server!.once('exit', (code) => fail(new Error(`The site server stopped (${code}).`)));
    });
  });
  test.afterAll(() => {
    server?.kill();
    rmSync(dist, { recursive: true, force: true });
  });

  test('each private page has its own title, icon name and manifest; the app keeps its own', async ({ request, mode }) => {
    test.skip(mode !== 'gents', 'one look');
    const own = { title: /<title>([^<]*)</, name: /apple-mobile-web-app-title" content="([^"]*)"/, manifest: /rel="manifest" href="([^"]*)"/ };
    const read = async (path: string) => {
      const response = await request.get(site + path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      return { html, title: own.title.exec(html)?.[1], name: own.name.exec(html)?.[1], manifest: own.manifest.exec(html)?.[1] };
    };
    for (const page of PAGES) {
      for (const address of [`/${page.path}/${LINK}`, `/${page.path}/${LINK}?view=1`]) {
        const { html, ...sent } = await read(address);
        expect(sent).toEqual({ title: page.name, name: page.name, manifest: page.manifest });
        expect(html.match(/rel="manifest"/g)).toHaveLength(1);
        expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
        // Nothing names another address as this page's own, and the link is not in the file.
        expect(html).not.toMatch(/rel="canonical"|og:url/);
        expect(html).toContain('content="noindex, nofollow"');
        expect(html).not.toContain(LINK);
        expect(html).toContain('<div id="root">');
      }
      const manifest = (await (await request.get(site + page.manifest)).json()) as Record<string, unknown>;
      expect(manifest).not.toHaveProperty('start_url');
      expect(manifest).toMatchObject({ name: page.name, display: 'standalone' });
    }
    for (const path of ['/queue', '/gift-cards', '/sale']) {
      const { html, ...sent } = await read(path);
      expect(sent).toEqual({ title: 'Saloqo', name: 'Saloqo', manifest: '/manifest.webmanifest' });
      expect(html).toContain('rel="canonical"');
    }
  });
});

const icon = (page: Page) =>
  page.evaluate(() => ({
    title: document.title,
    name: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute('content'),
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
  }));
const MINE = { title: 'My Booking', name: 'My Booking', manifest: '/booking.webmanifest' };

/** Submits, and proves that the private page is a new page: a mark left on the booking page is gone. */
async function bookAndOpen(page: Page, salonPage: string) {
  await page.evaluate(() => ((window as Window & { __bookingPage?: true }).__bookingPage = true));
  const loads: string[] = [];
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads.push(new URL(r.url()).pathname);
  });
  await id(page, 'booking-submit').click();
  await expect(id(page, 'my-booking-status')).toBeVisible({ timeout: 30_000 });
  const address = new URL(page.url()).pathname;
  expect(address).toMatch(/^\/booking\/[^/]+$/);
  expect(loads).toEqual([address]);
  expect(await page.evaluate(() => '__bookingPage' in window)).toBe(false);
  expect(await icon(page)).toEqual(MINE);
  // Back does not return to the filled-in form, where the same visit could be booked twice.
  await page.goBack().catch(() => null);
  expect(new URL(page.url()).pathname).not.toBe(salonPage);
}

test('after booking, the private page is a full new page with its own icon: one person', async ({ device, mode }) => {
  const s = await salon7(mode);
  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, `booking-service-${s.service}`).click();
  await id(visitor, `booking-day-${dubaiDate(2)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Omar Visitor');
  await bookAndOpen(visitor, `/b/${s.slug}`);
});

test('the same for a group', async ({ device, mode }) => {
  const s = await salon7(mode, { groups_on: true });
  const visitor = await device();
  await openPage(visitor, s);
  await id(visitor, 'booking-who-group').click();
  await id(visitor, 'guest-name-1').fill('Lina');
  await id(visitor, 'guest-name-2').fill('Maya');
  for (const n of [1, 2]) await id(visitor, `guest-${n}`).getByTestId(`booking-service-${s.service}`).click();
  await id(visitor, 'group-how-after').click();
  await id(visitor, `booking-day-${dubaiDate(3)}`).click();
  await id(visitor, 'booking-time-12:00').click();
  await visitorDetails(visitor, 'Lina Visitor');
  await bookAndOpen(visitor, `/b/${s.slug}`);
});

test('the same for pets', async ({ device, mode }) => {
  test.skip(mode !== 'gents', 'one look');
  const owner = await createOwner('pets');
  const slug = ok(await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true })) as string;
  const visitor = await device();
  await visitor.goto(`/b/${slug}`);
  await expect(id(visitor, 'online-pet-1')).toBeVisible({ timeout: 30_000 });
  await id(visitor, 'online-name-1').fill('Rex');
  await id(visitor, 'online-size-1-large').click();
  await id(visitor, 'online-services-1').getByTestId('booking-service-Bath').click();
  await id(visitor, 'online-add-pet').click();
  await id(visitor, 'online-name-2').fill('Luna');
  await id(visitor, 'online-kind-2-cat').click();
  await id(visitor, 'online-services-2').getByTestId('booking-service-Nail Trim').click();
  await id(visitor, `booking-day-${dubaiDate(1)}`).click();
  await idStarts(visitor, 'booking-time-').last().click();
  await visitorDetails(visitor, 'Sara Online');
  await bookAndOpen(visitor, `/b/${slug}`);
});
