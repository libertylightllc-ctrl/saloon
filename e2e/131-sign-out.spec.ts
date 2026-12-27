/**
 * Where signing out leads (owner, 27 Dec 2026): in a browser to the real website, with a full page load in the same
 * language; from the Home Screen to the sign-in; and to the sign-in with the reason for whoever was signed out without
 * asking. Back never shows salon data.
 *
 * On the development server and the test build "/" is the app, so the website is stood in for once signed in. With
 * E2E_REAL_SITE=1 the server is scripts/serve-web.mjs: the real website and Vercel's rules (CI also takes the pictures).
 */
import type { BrowserContext, Page } from '@playwright/test';

import ar from '../src/locales/ar.json';
import en from '../src/locales/en.json';
import { admin, createOwner, createStaff } from './support/api';
import { expect, test } from './support/fixtures';
import { id, ownerOn, snap, staffOn, tab, text } from './support/ui';

const REAL = process.env.E2E_REAL_SITE === '1';
const HERO = '#hero-title';

/** The website at "/" and "/ar", unless the server has the real one. Notes the cookies each page load arrived with. */
async function website(page: Page): Promise<string[]> {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (r.isNavigationRequest() && ['/', '/ar'].includes(new URL(r.url()).pathname)) void r.allHeaders().then((h) => seen.push(h.cookie ?? ''));
  });
  if (!REAL) {
    await page.route(
      (url) => url.pathname === '/' || url.pathname === '/ar',
      (route) =>
        route.request().isNavigationRequest()
          ? route.fulfill({ contentType: 'text/html', body: `<html lang="${route.request().url().endsWith('/ar') ? 'ar' : 'en'}"><h1 id="hero-title">Website</h1></html>` })
          : route.fallback(),
    );
  }
  return seen;
}

/** Saloqo opened from the Home Screen. */
const fromHomeScreen = (context: BrowserContext) =>
  context.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query.includes('display-mode: standalone') ? ({ ...real(query), matches: true, addEventListener: () => undefined, removeEventListener: () => undefined } as MediaQueryList) : real(query);
  });

/** Presses Back a few times, looking for the salon on the screen all the while. */
async function backShowsNothing(page: Page, secret: string) {
  await page.addInitScript((words) => {
    const look = () => {
      if (document.body?.innerText.includes(words)) sessionStorage.setItem('test.leak', location.pathname);
      requestAnimationFrame(look);
    };
    look();
  }, secret);
  for (let i = 0; i < 3; i++) {
    await page.goBack({ waitUntil: 'commit' }).catch(() => undefined);
    await page.waitForTimeout(1500);
    await expect(page.getByText(secret)).toHaveCount(0);
  }
  expect(await page.evaluate(() => sessionStorage.getItem('test.leak'))).toBeNull();
}

test('in a browser: the real website, loaded as a page of its own, with no welcome page of the app before it; Back shows nothing', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  const loads = await website(page);
  await tab(page, 'customers');
  await tab(page, 'more');
  const name = await id(page, 'more-name').innerText();
  await page.evaluate(() => ((window as unknown as { sameApp: boolean }).sameApp = true));
  await id(page, 'sign-out').click();
  await expect(page.locator(HERO)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  expect(await page.evaluate(() => 'sameApp' in window)).toBe(false);
  // The server is asked without the "signed in here" cookie, or it would send the app.
  await expect.poll(() => loads.length).toBeGreaterThan(0);
  expect(loads.at(-1)).not.toContain('sq_in=1');
  if (REAL) await snap(page, 'signout-en-website', mode);
  await backShowsNothing(page, name);
});

test('in Arabic: the Arabic website', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await website(page);
  await tab(page, 'more');
  await id(page, 'more-language').click();
  await page.getByRole('button', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await id(page, 'sign-out').click();
  await expect(page.locator(HERO)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  if (REAL) await snap(page, 'signout-ar-website', mode);
});

test('signed out, /welcome and "About" on the sign-in are the website too', async ({ page }) => {
  await website(page);
  await page.goto('/welcome');
  await expect(page.locator(HERO)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  await page.goto('/sign-in');
  await id(page, 'link-about').click();
  await expect(page.locator(HERO)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
});

test('from the Home Screen: the sign-in page, also when it opens signed out; Back shows nothing', async ({ page, context, mode }) => {
  await fromHomeScreen(context);
  const owner = await createOwner(mode);
  await page.goto('/?app=1');
  await expect(id(page, 'sign-in-submit')).toBeVisible();
  await expect(id(page, 'link-about')).toHaveCount(0);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  const name = await id(page, 'more-name').innerText();
  await id(page, 'sign-out').click();
  await expect(id(page, 'sign-in-submit')).toBeVisible();
  await expect(id(page, 'session-notice')).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe('/sign-in');
  await snap(page, 'signout-en-home-screen', mode);
  await backShowsNothing(page, name);

  await page.goto('/sign-in');
  await id(page, 'language-button').click();
  await text(page, 'العربية', true).click();
  await expect(id(page, 'sign-in-submit')).toHaveText(ar.auth.signIn.action);
  await snap(page, 'signout-ar-home-screen', mode);
});

test('signed out everywhere, or the session ran out: the sign-in with the reason, in a browser too', async ({ page, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await website(page);
  /** Ends every session of the person on the server; this browser finds out when it next renews its own. */
  const endAll = () =>
    page
      .evaluate(() => {
        const key = Object.keys(localStorage).find((k) => /^sb-.+-auth-token$/.test(k))!;
        const session = JSON.parse(localStorage.getItem(key)!) as { access_token: string; expires_at: number };
        localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }));
        return session.access_token;
      })
      .then(async (token) => expect((await admin.auth.admin.signOut(token, 'global')).error).toBeNull());
  await endAll();
  await page.goto('/customers');
  await expect(id(page, 'session-notice')).toContainText(en.errors.not_signed_in);
  expect(new URL(page.url()).pathname).toBe('/sign-in');
  await snap(page, 'signout-en-ended', mode);
  await id(page, 'language-button').click();
  await text(page, 'العربية', true).click();
  await expect(id(page, 'session-notice')).toContainText(ar.errors.not_signed_in);
  await snap(page, 'signout-ar-ended', mode);
});

test('a second tab hears of a sign-out: the sign-in with the reason, no salon left on it', async ({ page, context, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  const second = await context.newPage();
  await second.goto('/more');
  await expect(id(second, 'more-name')).toBeVisible();
  const name = await id(second, 'more-name').innerText();
  await website(page);
  await tab(page, 'more');
  await id(page, 'sign-out').click();
  await expect(page.locator(HERO)).toBeVisible();
  await expect(id(second, 'session-notice')).toContainText(en.errors.not_signed_in);
  await expect(second.getByText(name)).toHaveCount(0);
});

test('a login that is switched off: the sign-in with the reason, from the Home Screen and in a browser', async ({ page, device, mode }) => {
  const owner = await createOwner(mode);
  const staff = await createStaff(owner, 'cashier');
  const phone = await device();
  await fromHomeScreen(phone.context());
  for (const p of [page, phone]) {
    await staffOn(p, mode, owner.code, staff.username, staff.password);
    await website(p);
  }
  await admin.from('members').update({ active: false }).eq('business_id', owner.businessId).eq('role', 'cashier').throwOnError();
  for (const p of [page, phone]) {
    await expect(id(p, 'session-notice')).toContainText(en.errors.disabled);
    expect(new URL(p.url()).pathname).toBe('/sign-in');
  }
});

test('without internet: the sign-in, never the browser\'s error page', async ({ page, context, mode }) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await context.setOffline(true);
  await id(page, 'sign-out').click();
  await expect(id(page, 'sign-in-submit')).toBeVisible({ timeout: 30_000 });
  await context.setOffline(false);
});
