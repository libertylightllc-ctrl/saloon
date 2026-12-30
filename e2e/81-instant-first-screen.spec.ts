/**
 * The instant first screen (speed project, 13 Dec 2026): on a phone the page draws the top of the sign-in page and of a
 * booking link before the app's code has loaded (scripts/site/bootShell.mjs), and the app takes it away once its own
 * screen is on (src/lib/bootShell.ts). The copy's heading must sit exactly where the app then draws it, or the page
 * would jump. Only the built app's page has the script; on the development server these tests are skipped.
 */
import type { Locator, Page } from '@playwright/test';

import M from '../src/theme/midnight.json';
import { admin, createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { cssColour, id, snap } from './support/ui';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the text itself is drawn (not its whole line). */
const textBox = (el: Locator): Promise<Box> =>
  el.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

/** Where an element's own box is. */
const elementBox = (el: Locator): Promise<Box> =>
  el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

function expectSamePlace(app: Box, copy: Box, keys: readonly (keyof Box)[] = ['x', 'y', 'w', 'h']) {
  for (const k of keys) expect(Math.abs(app[k] - copy[k]), `${k}: app ${app[k]}, copy ${copy[k]}`).toBeLessThanOrEqual(1.5);
}

/** The page as it first shows, before any of the app's code runs: the instant copy alone. */
async function copyAlone(page: Page, url: string, name: string, mode: Parameters<typeof snap>[2]): Promise<{ title: Box; card: Box | null }> {
  await page.route('**/_expo/static/js/**', (route) => route.abort());
  await page.goto(url);
  const title = page.locator('#boot .bs-text').first();
  await expect(title).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await snap(page, `instant-${name}-copy`, mode);
  const box = await textBox(title);
  const card = page.locator('#boot .bs-card');
  const cardBox = (await card.count()) ? await elementBox(card) : null;
  await page.unroute('**/_expo/static/js/**');
  return { title: box, card: cardBox };
}

test.beforeEach(async ({ page }) => {
  const html = await (await page.request.get('/sign-in')).text();
  test.skip(!html.includes('id="boot-shell"'), 'only the built app draws an instant first screen');
});

for (const [lang, title] of [
  ['en', 'Welcome back'],
  ['hi', 'फिर से स्वागत है'],
] as const) {
  test(`sign-in (${lang}): the instant heading and card sit where the app draws them, and go when the app is on`, async ({ page, mode }) => {
    await page.addInitScript((code) => localStorage.setItem('settings.language', code), lang);
    const copy = await copyAlone(page, '/sign-in', `sign-in-${lang}`, mode);
    await page.goto('/sign-in');
    const heading = page.getByRole('heading', { name: title });
    await expect(heading).toBeVisible();
    await expect(page.locator('#boot')).toHaveCount(0);
    await snap(page, `instant-sign-in-${lang}-app`, mode);
    expectSamePlace(await textBox(heading), copy.title);
    // The form's card (the white card round the Owner / Staff tabs; found from the Owner tab): same place and width; its height is the form's.
    const appCard = await id(page, 'sign-in-as-owner').evaluate((node) => {
      let el: Element | null = node;
      while (el && getComputedStyle(el).borderTopLeftRadius !== '28px') el = el.parentElement;
      const r = (el ?? node).getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    expect(copy.card).not.toBeNull();
    expectSamePlace(appCard, copy.card!, ['x', 'y', 'w']);
  });
}

for (const address of ['', 'Shop 4, Al Barsha 1, Dubai']) {
  test(`booking link${address ? ' with an address' : ''}: the salon’s name in the band sits where the app draws it, in the salon’s colour, and goes when the app is on`, async ({ device, mode }) => {
    const name = `Northside Barbers ${mode}`;
    const owner = await createOwner(mode, { businessName: name });
    const { data: slug, error } = await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true });
    expect(error).toBeNull();
    if (address) expect((await admin.from('branches').update({ address }).eq('id', owner.branchId)).error).toBeNull();
    const visitor = await device();
    // What the booking link's function adds to the page on the live site (api/_lib/bookingPreview.ts), put in as the
    // page is read, before the instant screen's script runs. (A page handed to the browser by the test instead counts as
    // from the internet, and Chrome then keeps it from this computer's database.)
    await visitor.addInitScript(([salon, place, type]) => {
      const add = () => {
        if (!document.head || document.querySelector('meta[name="saloqo:salon"]')) return false;
        const meta = document.createElement('meta');
        meta.name = 'saloqo:salon';
        meta.content = salon!;
        Object.assign(meta.dataset, { address: place, type });
        document.head.append(meta);
        return true;
      };
      if (!add()) new MutationObserver((_, watch) => add() && watch.disconnect()).observe(document, { childList: true, subtree: true });
    }, [name, address, mode]);
    const copy = await copyAlone(visitor, `/b/${slug}`, 'booking', mode);
    const colour = await visitor.locator('#boot .bs-band').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(colour).toBe(cssColour(M[mode === 'ladies' ? 'ladies-accent' : 'gents-accent']));
    await visitor.goto(`/b/${slug}`);
    const heading = visitor.getByRole('heading', { name }).first();
    await expect(heading).toBeVisible();
    await expect(visitor.locator('#boot')).toHaveCount(0);
    await snap(visitor, 'instant-booking-app', mode);
    // The app's own band has the same colour.
    expect(
      await heading.evaluate((node) => {
        let el: Element | null = node;
        while (el && /, 0\)$/.test(getComputedStyle(el).backgroundColor)) el = el.parentElement;
        return el ? getComputedStyle(el).backgroundColor : '';
      }),
    ).toBe(colour);
    expectSamePlace(await textBox(heading), copy.title);
  });
}

test('a phone whose language the app does not have gets no copy (the app may pick one by country)', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'de-DE', viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('**/_expo/static/js/**', (route) => route.abort());
  await page.goto('/sign-in');
  await expect(page.locator('#boot')).toHaveCount(0);
  await context.close();
});
