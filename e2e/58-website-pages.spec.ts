/**
 * The website's home page as real HTML (website brief 4.1–4.6, 2026-10-22), built by scripts/site/build.mjs and served
 * with vercel.json's rules (scripts/serve-web.mjs): search engines get the words, price and questions without
 * JavaScript; "/" opens the app for anyone signed in on the device; each language has its own address; sign-in links
 * and the hand-over to the app (salon type, language) keep working. The app itself is a stand-in page here.
 */
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';

const APP =
  '<!doctype html><title>app</title><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" /><link rel="manifest" href="/manifest.webmanifest" />' +
  '<meta name="apple-mobile-web-app-title" content="Saloqo" /><p id="app">the app</p>';
let dist = '';
let server: ChildProcess | null = null;
let site = '';

test.beforeAll(async ({}, info) => {
  dist = mkdtempSync(join(tmpdir(), 'saloqo-site-'));
  writeFileSync(join(dist, 'index.html'), APP);
  execFileSync('node', ['scripts/site/build.mjs', dist], { stdio: 'pipe' });
  const port = 8290 + info.workerIndex;
  site = `http://127.0.0.1:${port}`;
  server = spawn('node', ['scripts/serve-web.mjs', String(port), dist], { stdio: 'pipe' });
  await new Promise<void>((done) => server!.stdout!.once('data', () => done()));
});

test.afterAll(() => {
  server?.kill();
  rmSync(dist, { recursive: true, force: true });
});

/** A visitor outside the UAE, by country (Vercel's /api/geo, which only Vercel answers; global pricing brief, A1.9). */
const outsideUae = (page: Page) => page.route('**/api/geo', (route) => route.fulfill({ json: { country: 'FR' } }));

/** Errors on the page, apart from what only Vercel answers (/api/geo, the analytics script). */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404|Not Found|insights/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

/** The page without its footer, which names Dubai and the UAE page's dirhams (owner, 31 Dec 2026). */
const noFooter = (html: string) => {
  const rest = html.replace(/<footer[\s\S]*?<\/footer>/, '');
  expect(rest.length).toBeLessThan(html.length);
  return rest;
};

test('search engines read the words, the price and the questions without JavaScript', async ({ request }) => {
  const html = await (await request.get(`${site}/`)).text();
  expect(html).toContain('<h1 class="t-hero" id="hero-title">Your Salon, Balanced To The Last Coin.</h1>');
  expect(html).toContain('Daily Cash Closing');
  // USD for every visitor, per branch, three billing lengths (global pricing brief of 12 Dec 2026, A1.3); no AED, no
  // dirham anywhere in the page (A5) above the footer.
  // The 6- and 12-month savings as badges (premium redesign of 12 Dec 2026, Part 3.7).
  for (const price of ['USD\u00a013.99 a month', '<bdi class="amt">USD\u00a075.55</bdi>', 'Save 10%', '<bdi class="amt">USD\u00a0139.90</bdi>', '2 Months Free', '+ USD\u00a02.99 a month for each extra person', 'Under USD\u00a00.50 a day']) {
    expect(html).toContain(price);
  }
  expect(html).not.toContain('AED');
  expect(noFooter(html)).not.toMatch(/dirham|درهم|د\.إ/i);
  // One USD offer for search engines, for every country; the preview's words are the new headline.
  expect(html).toContain('"offers":[{"@type":"Offer","price":"13.99","priceCurrency":"USD"');
  expect(html).not.toContain('eligibleRegion');
  expect(html).toContain('<meta property="og:image:alt" content="Your Salon, Balanced To The Last Coin.">');
  expect(html).toContain('worldwide');
  expect(html).toContain('Try It Free');
  expect(html).toContain('No auto-renewal · No contract · Free booking page, no commission · Export your data any time');
  expect(html).not.toMatch(/7[- ]day|7 days|Nothing renews/i);
  expect(html).toContain('How Much Does It Cost?');
  // "How Long Is It Free?" with the days from Console → Settings (owner's fix list round 2, A2).
  expect(html).toContain('New salons get 30 days free. Nothing is charged unless you choose a plan');
  expect(html).toContain('"text":"New salons get 30 days free. Nothing is charged unless you choose a plan, and your data stays: you can view and export it any time."');
  expect(html).not.toContain('under More → Plan &amp; billing');
  expect(html).toContain('"@type":"SoftwareApplication"');
  expect(html).toContain('"@type":"FAQPage"');
  // Who Saloqo is (website fixes of 12 Dec 2026, C1, C2): the company as its own block, and as the app's publisher.
  expect(html).toContain('"publisher":{"@type":"Organization","name":"Saloqo","url":"https://www.saloqo.com/"}');
  expect(html).toContain('"@type":"Organization","name":"Saloqo","url":"https://www.saloqo.com/","logo":"https://www.saloqo.com/icons/icon-512.png"');
  expect(html).toContain('"address":{"@type":"PostalAddress","addressLocality":"Dubai","addressCountry":"AE"}');
  expect(html).toContain('"contactType":"sales"');
  expect(html).toContain('"availableLanguage":["English","Arabic","Hindi","Urdu","Spanish","French","Portuguese"]');
  expect(html).toContain('"sameAs":["https://www.instagram.com/saloqosq","https://www.facebook.com/saloqo","https://www.youtube.com/@saloqoapp"]');
  // YouTube is for search engines only (owner, 1 Jan 2027): no link on the page.
  expect(html).not.toContain('href="https://www.youtube.com');
  expect(html).toContain('<link rel="canonical" href="https://www.saloqo.com/">');
  expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  expect(html.match(/rel="alternate" hreflang=/g)).toHaveLength(8);
  // /welcome is the same page: one address for search engines. Arabic at /ar, right to left.
  const welcome = await request.get(`${site}/welcome`, { maxRedirects: 0 });
  expect([welcome.status(), welcome.headers().location]).toEqual([308, '/']);
  const ar = await (await request.get(`${site}/ar`)).text();
  expect(ar).toContain('<html lang="ar" dir="rtl">');
  expect(ar).toContain('<link rel="canonical" href="https://www.saloqo.com/ar">');
  // Signed in on this device: the app, at "/" and /welcome (131-sign-out: once signed out, on to this page).
  const signedIn = { headers: { cookie: 'sq_in=1' } };
  expect(await (await request.get(`${site}/`, signedIn)).text()).toBe(APP);
  expect(await (await request.get(`${site}/welcome`, signedIn)).text()).toBe(APP);
  // Sign-up is the app with its own title, not to be listed (B).
  const signUp = await (await request.get(`${site}/sign-up`)).text();
  expect(signUp).toContain('<title>Start free – Saloqo</title>');
  expect(signUp).toContain('<p id="app">the app</p>');
  // Robots: the home pages, legal pages and booking pages; not the app. The sitemap is allowed too (Search Console
  // brief, B): "Disallow: /" alone kept Google from reading it.
  const robots = await (await request.get(`${site}/robots.txt`)).text();
  expect(robots).toContain('Allow: /b/');
  expect(robots).toContain('Allow: /sitemap.xml$');
  expect(robots).toContain('Allow: /llms.txt$');
  expect(robots).toContain('Disallow: /');
  expect(robots).toContain('Sitemap: https://www.saloqo.com/sitemap.xml');
  const sitemap = await (await request.get(`${site}/sitemap.xml`)).text();
  expect(sitemap).toContain('<loc>https://www.saloqo.com/ur</loc>');
  expect(sitemap).not.toContain('/sign-in');
  // Every page with the day its content last changed (C; website fixes of 12 Dec 2026, F1), kept for the next build.
  // (With the six pages about one kind of salon, 29 Dec 2026; 151-website-topic-pages.spec.ts.)
  expect(sitemap.match(/<url>/g)).toHaveLength(16);
  expect(sitemap.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)).toHaveLength(16);
  expect(sitemap).not.toContain('/b/');
  const dates = await (await request.get(`${site}/site/lastmod.json`)).json();
  expect(Object.keys(dates).sort()).toEqual(['/', '/ar', '/barbershop-software', '/beauty-salon-software', '/contact', '/es', '/fr', '/hi', '/pet-grooming-software', '/privacy', '/pt', '/salon-software-uae', '/spa-and-nail-salon-software', '/terms', '/unisex-salon-software', '/ur']);
  expect(sitemap).toContain(`<loc>https://www.saloqo.com/privacy</loc><lastmod>${dates['/privacy'].lastmod}</lastmod>`);
  // Google's ownership check on every language's home page, in the HTML the server sends (A1).
  const tag = '<meta name="google-site-verification" content="s8rw9a3C-j2HVY_4St1H1zBDo3-JIAu1hx49hdBqSus" />';
  for (const path of ['/', '/ar', '/hi', '/ur', '/es', '/fr', '/pt']) {
    expect((await (await request.get(`${site}${path}`)).text()).split(tag)).toHaveLength(2);
  }
});

// Owner, 30 Dec 2026: Saloqo is worldwide. Every page says who it is for, in its own language; only the company line
// (the address) and the UAE page name Dubai.
// The company line is "© year Saloqo" until Console → Settings → Company has a name (still-open brief of 29 Nov 2026,
// Part 1.2; 85-console-company.spec.ts checks it with one). Instagram and Facebook beside "WhatsApp Us" (C3).
test('every page says, in its language, that Saloqo is for salons around the world; the pilot offer is gone', async ({ request }) => {
  const lines: Record<string, string> = {
    '/': 'For salons, barbershops, spas and pet groomers around the world.',
    '/ar': 'للصالونات ومحلات الحلاقة والسبا والعناية بالحيوانات الأليفة حول العالم.',
    '/hi': 'दुनिया भर के सैलून, बार्बरशॉप, स्पा और पेट ग्रूमिंग सैलून के लिए।',
    '/ur': 'دنیا بھر کے سیلونز، باربر شاپس، اسپاز اور پیٹ گرومنگ سیلونز کے لیے۔',
    '/es': 'Para salones, barberías, spas y peluquerías de mascotas de todo el mundo.',
    '/fr': 'Pour les salons, barbiers, spas et salons de toilettage du monde entier.',
    '/pt': 'Para salões, barbearias, spas e salões de banho e tosa do mundo todo.',
  };
  // The year in Dubai, where the company is, as the website counts it (not this machine's).
  const year = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Dubai', year: 'numeric' }).format(new Date());
  for (const [path, line] of Object.entries(lines)) {
    const html = await (await request.get(`${site}${path}`)).text();
    expect(html, path).toContain(`<p class="areas">${line}</p>`);
    expect(html, path).toContain(`<p class="company"><span data-company-line>© ${year} Saloqo</span></p>`);
    expect(html, path).toContain('<a class="talk" href="https://www.instagram.com/saloqosq" target="_blank" rel="noopener noreferrer">');
    expect(html, path).toContain('<a class="talk" href="https://www.facebook.com/saloqo" target="_blank" rel="noopener noreferrer">');
    // The pilot offer is off the website (owner, 30 Dec 2026): no bar, menu link, section, form or word of it.
    // The WhatsApp link's ready message is the owner's own text from the Console (a new database still has the first one).
    const words = html.replace(/https:\/\/wa\.me\/[^"\\]*/g, '');
    expect(words, path).not.toMatch(/pilot|pilote|piloto|पायलट|پائلٹ|البرنامج التجريبي/i);
    // "Made in Dubai" stands only in the footer (owner, 31 Dec 2026).
    expect(noFooter(html), path).not.toMatch(/Made in Dubai|Built In Dubai|طُوِّر في دبي|दुबई में बना|دبئی میں بنا|Creado en Dubái|Conçu à Dubaï|Feito em Dubai/i);
    // Old addresses of the offer lead to the home page in the same language.
    const old = await request.get(`${site}${path === '/' ? '' : path}/pilot`, { maxRedirects: 0 });
    expect([old.status(), old.headers().location], path).toEqual([307, path]);
  }
  const en = await (await request.get(`${site}/`)).text();
  // The subtitle ends at "…in one app, in 7 languages." (A4.6).
  expect(en).toContain('licence reminders in one app, in 7 languages.</p>');
  expect(en).not.toContain('barber shop');
  expect(en).not.toContain('For salons in Dubai, Sharjah');
});

// Website fixes of 12 Dec 2026, E: a plain summary for AI tools, with the prices the home page shows.
test('/llms.txt: plain text that AI tools may read, with the live prices, for every country', async ({ request }) => {
  const res = await request.get(`${site}/llms.txt`);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('text/plain; charset=utf-8');
  const text = await res.text();
  expect(text.startsWith('# Saloqo\n\n> Saloqo is a salon and barbershop management app')).toBe(true);
  expect(text).toContain('For salons, barbershops, spas and pet groomers around the world.');
  expect(text).toContain('- Countries: works in every country.');
  expect(text).not.toMatch(/pilot[^e]|Made in Dubai|Built in Dubai/);
  expect(text).toContain('- Price: USD 13.99 a month per branch for up to 4 people; USD 2.99 a month for each extra person. Free trial, no card needed. No booking commission.');
  expect(text).toContain('- [Pricing](https://www.saloqo.com/#pricing)');
  expect(text).toContain('- Instagram: https://www.instagram.com/saloqosq\n- Facebook: https://www.facebook.com/saloqo\n');
});

test('every page of the app opens; any other address is a real "not found"; contact, privacy and terms have their titles', async ({ request }) => {
  // Every screen in app/ (the build stops if vercel.json misses one), as a visitor without the signed-in cookie.
  const routes: string[] = JSON.parse(
    execFileSync('node', ['--input-type=module', '-e', "import { appRoutes } from './scripts/site/pages.mjs'; console.log(JSON.stringify(appRoutes('app')))"], { encoding: 'utf8' }),
  );
  expect(routes.length).toBeGreaterThan(50);
  for (const route of routes) {
    const res = await request.get(`${site}/${route}`, { maxRedirects: 0 });
    if (route.startsWith('b/')) {
      // A booking link goes to its preview function first (D1), which runs only on Vercel; "?app=1" skips it.
      expect.soft(res.headers()['x-function'], route).toBe('/api/booking-preview?slug=x1');
      expect.soft((await request.get(`${site}/${route}?app=1`, { maxRedirects: 0 })).status(), `${route}?app=1`).toBe(200);
    } else expect.soft(res.status(), route).toBe(route === 'welcome' ? 308 : 200);
  }
  for (const path of ['/nope', '/queue/extra', '/wp-login.php', '/b']) {
    const res = await request.get(`${site}${path}`);
    expect(res.status(), path).toBe(404);
    const html = await res.text();
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toContain('<title>Page not found – Saloqo</title>');
  }
  expect((await request.get(`${site}/queue/`, { maxRedirects: 0 })).headers().location).toMatch(/\/queue$/);
  for (const [path, title] of [['/contact', 'Contact Saloqo'], ['/privacy', 'Privacy policy – Saloqo'], ['/terms', 'Terms of use – Saloqo']]) {
    expect(await (await request.get(`${site}${path}`)).text()).toContain(`<title>${title}</title>`);
  }
  // Sign-in, sign-up and the console: their own title, not to be listed, no canonical address (website fixes of
  // 12 Dec 2026, B); robots.txt still lets search engines read the first two, so they see it.
  for (const [path, title] of [['/sign-in', 'Sign in – Saloqo'], ['/sign-up', 'Start free – Saloqo'], ['/console', 'Console – Saloqo']]) {
    const res = await request.get(`${site}${path}`);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html, path).toContain(`<title>${title}</title>`);
    expect(html, path).toContain('<meta name="robots" content="noindex, follow" />');
    expect(html, path).not.toContain('rel="canonical"');
  }
  // The Console's own address (30 Dec 2026): every page there is the Console, with its own icon and name for a phone.
  for (const path of ['/', '/console?tab=salons', '/sign-in']) {
    const res = await request.get(`${site}${path}`, { headers: { host: `console.localhost:${new URL(site).port}` } });
    const html = await res.text();
    expect(html, path).toContain('console-apple-touch-icon');
    expect(html, path).toContain('content="Saloqo Console"');
    expect(html, path).toContain('/console.webmanifest');
    expect(html, path).toContain('noindex');
    expect(await (await request.get(`${site}${path}`)).text(), path).not.toContain('console-apple-touch-icon');
  }
  const robots = await (await request.get(`${site}/robots.txt`)).text();
  expect(robots).toContain('Allow: /sign-in$');
  expect(robots).toContain('Allow: /sign-up$');
});

// Batch 2, item 9 (approved 14 Dec 2026): the language in the address, else the one chosen on the site, else the
// phone's, else English; Arabic and Urdu right to left; nothing wider than a small phone.
test('"not found" speaks the visitor\'s language', async ({ browser }) => {
  const cases: [string, string, string | null, string, string, string, 'rtl' | 'ltr'][] = [
    ['/ar/nope', 'en-US', null, 'ar', 'الصفحة غير موجودة', '/ar', 'rtl'],
    ['/ur/abc/def', 'en-US', null, 'ur', 'صفحہ نہیں ملا', '/ur', 'rtl'],
    ['/nope', 'en-US', 'fr', 'fr', 'Page introuvable', '/fr', 'ltr'],
    ['/nope', 'hi-IN', null, 'hi', 'पेज नहीं मिला', '/hi', 'ltr'],
    ['/nope', 'de-DE', null, 'en', 'Page Not Found', '/', 'ltr'],
  ];
  for (const [path, locale, chosen, lang, title, home, dir] of cases) {
    const context = await browser.newContext({ locale, viewport: { width: 320, height: 640 } });
    if (chosen) await context.addInitScript((code) => localStorage.setItem('settings.language', code), chosen);
    const page = await context.newPage();
    const errors = watchErrors(page);
    expect((await page.goto(`${site}${path}`))!.status(), path).toBe(404);
    await expect(page.locator('html'), path).toHaveAttribute('lang', lang);
    await expect(page.locator('html'), path).toHaveAttribute('dir', dir);
    await expect(page.locator('h1'), path).toHaveText(title);
    await expect(page.locator('a.go'), path).toHaveAttribute('href', home);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    expect(errors, path).toEqual([]);
    await context.close();
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Dubai', locale: 'en-US' });

  test('"Try It Free" stays on screen, the calculator and the questions work, a salon type goes on to the sign-up', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${site}/`);
    // A visitor in the UAE (by time zone until /api/geo answers) sees the same headline and dollars as everyone.
    await expect(page.locator('h1')).toHaveText('Your Salon, Balanced To The Last Coin.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    // The saving as a badge (premium redesign of 12 Dec 2026, Part 3.7).
    await expect(page.getByTestId('plan-6').locator('.plan-price')).toHaveText('USD\u00a075.55');
    await expect(page.getByTestId('plan-6').locator('.badge')).toHaveText('Save 10%');
    await expect(page.getByTestId('plan-12').locator('.badge')).toHaveText('2 Months Free');
    await expect(page.getByTestId('landing-per-day')).toHaveText('Under USD\u00a00.50 a day');
    // Three checks under the buttons; four equal facts in the strip under the hero, two by two (A4.3, A4.4; premium
    // redesign, Part 3.4); no rotating word.
    await expect(page.locator('.checks li')).toHaveText(['No card needed', 'Set up in minutes', 'Export your data any time']);
    const facts = page.locator('.facts > li');
    await expect(facts).toHaveText(['Sell In Your Own Currency', /^7 Languages/, 'Free Booking Page, No Commission', 'Private Data For Every Salon']);
    const boxes = await facts.evaluateAll((items) => items.map((i) => i.getBoundingClientRect()).map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) })));
    expect(boxes[0]!.y).toBe(boxes[1]!.y);
    expect(boxes[2]!.y).toBe(boxes[3]!.y);
    expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y);
    expect(Math.abs(boxes[0]!.w - boxes[1]!.w)).toBeLessThanOrEqual(1);
    await expect(page.locator('.ticker')).toHaveCount(0);
    // "7 Languages" is a fixed label; a tap shows the list, another tap hides it.
    const list = page.locator('#fact-langs');
    await expect(list).toBeHidden();
    await page.locator('.fact-pop').click();
    await expect(list.locator('li')).toHaveText(['English', 'العربية', 'हिन्दी', 'اردو', 'Español', 'Français', 'Português']);
    await page.locator('.fact-pop').click();
    await expect(list).toBeHidden();
    // The sticky header keeps "Try It Free" on screen however far down.
    await page.mouse.move(195, 400);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, 300);
    await expect(page.locator('[data-start="header"]')).toBeInViewport();
    // 2 branches of 5 people for 12 months: (139.90 + 29.90) × 2 (branches can be added since Phase 6). One row per
    // branch, each with its staff who sign in and its price (Release 3.1, G).
    await expect(page.locator('.calc-who')).toHaveText("The owner and the accountant count at the first branch. Staff who don't sign in are free.");
    await page.locator('[data-more-btn="calc"]').click();
    await page.selectOption('[data-calc="branches"]', '2');
    await page.selectOption('[data-calc-people="1"]', '5');
    await page.selectOption('[data-calc-people="2"]', '5');
    await page.selectOption('[data-calc="months"]', '12');
    await expect(page.locator('[data-calc-total]')).toHaveText('Total: USD\u00a0339.60');
    await expect(page.locator('[data-branch-row]:visible [data-branch-name]')).toHaveText(['Branch 1', 'Branch 2']);
    await expect(page.locator('[data-branch-price="2"]')).toHaveText('USD\u00a0169.80');
    // A third branch with 3 people (no extra logins): 339.60 + 139.90.
    await page.selectOption('[data-calc="branches"]', '3');
    await page.selectOption('[data-calc-people="3"]', '3');
    await expect(page.locator('[data-calc-total]')).toHaveText('Total: USD\u00a0479.50');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    await expect(page.locator('details[data-faq="branches"]')).toHaveCount(1);
    await expect(page.locator('#pricing')).toContainText('Every Branch In One Owner Login');
    await page.locator('details[data-faq="price"] summary').click();
    await expect(page.locator('details[data-faq="price"] p')).toContainText('USD\u00a013.99 a month per branch, for up to 4 people');
    // Four salon types to choose from (brief 5.4).
    await expect(page.locator('a[data-type]')).toHaveCount(5);
    // Start free → the salon types → the sign-up, with the type and the language kept for the app.
    await page.locator('[data-start="hero"]').click();
    await page.locator('a[data-type="ladies"]').click();
    await expect(page.locator('#app')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/sign-up');
    expect(await page.evaluate(() => [localStorage.getItem('device.salonType'), localStorage.getItem('settings.language')])).toEqual(['ladies', 'en']);
    expect(errors).toEqual([]);
  });

  test('a phone set to Arabic opens /ar; someone who chose English stays on "/"', async ({ browser }) => {
    const arabic = await browser.newContext({ locale: 'ar', viewport: { width: 390, height: 844 } });
    const page = await arabic.newPage();
    await page.goto(`${site}/`);
    await expect(page).toHaveURL(`${site}/ar`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    // On a phone the languages are in the header's menu.
    await page.locator('details.menu summary').click();
    await page.locator('details.menu a[data-lang="en"]').click();
    await expect(page).toHaveURL(`${site}/`);
    await expect(page.locator('h1')).toHaveText('Your Salon, Balanced To The Last Coin.');
    await arabic.close();
  });

  test('signed in on this device, or back from a sign-in link: the app at "/"; the language pages stay the website', async ({ page }) => {
    await page.goto(`${site}/#access_token=abc&type=signup`);
    await expect(page.locator('#app')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/auth-callback');
    expect(new URL(page.url()).hash).toBe('#access_token=abc&type=signup');
    // On a page without the app: the app still open would throw this made-up sign-in away again.
    await page.goto(`${site}/robots.txt`);
    await page.evaluate(() => localStorage.setItem('sb-local-auth-token', '{}'));
    await page.goto(`${site}/`);
    await expect(page.locator('#app')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');    // The language pages are the website, signed in or not (the owner's answers to the A-to-Z report, 14 Dec 2026). A new
    // tab, so the once-per-tab rule cannot be what keeps it there.
    const urdu = await page.context().newPage();
    await urdu.goto(`${site}/ur`);
    await urdu.waitForLoadState('networkidle');
    expect(new URL(urdu.url()).pathname).toBe('/ur');
    await expect(urdu.locator('html')).toHaveAttribute('lang', 'ur');
    await expect(urdu.locator('h1')).toBeVisible();
    await expect(urdu.locator('#app')).toHaveCount(0);
    await urdu.close();
  });
});

test.describe('on a computer outside the UAE', () => {
  // A mouse, no touch screen: the "7 Languages" list opens on hover only where the device can hover.
  test.use({ viewport: { width: 1366, height: 720 }, timezoneId: 'Europe/Paris', locale: 'fr-FR', hasTouch: false });

  test('the same dollars and headline as everyone; no currency switch; an old "AED" choice shows dollars', async ({ page }) => {
    const errors = watchErrors(page);
    // A visitor who picked AED in the old footer switch (global pricing brief of 12 Dec 2026, A1.4).
    await page.addInitScript(() => localStorage.setItem('sq.currency', 'AED'));
    await page.goto(`${site}/fr`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('h1')).toHaveText('Votre salon, juste à la pièce près.');
    await expect(page.getByTestId('plan-1').locator('.plan-price')).toHaveText('USD\u00a013.99 par mois');
    await expect(page.locator('[data-currency]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('sq.currency'))).toBeNull();
    await expect(page.locator('footer .areas')).toHaveText('Pour les salons, barbiers, spas et salons de toilettage du monde entier.');
    // Four equal columns on a computer, side by side; hovering "7 langues" shows the list.
    const boxes = await page.locator('.facts > li').evaluateAll((items) => items.map((i) => i.getBoundingClientRect()).map((r) => ({ y: Math.round(r.y), w: Math.round(r.width) })));
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
    expect(Math.max(...boxes.map((b) => b.w)) - Math.min(...boxes.map((b) => b.w))).toBeLessThanOrEqual(1);
    await page.locator('.fact-pop').hover();
    await expect(page.locator('#fact-langs')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test('fits the screen in Hindi', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${site}/hi`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('the app pictures and the tour', () => {
  test.use({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Dubai' });

  test('only the visitor\'s language downloads (one USD set), each picture described; "See How It Works" walks through a day', async ({ page }) => {
    const errors = watchErrors(page);
    const sets = new Set<string>();
    page.on('request', (r) => {
      const m = /\/shots\/(\w+)\/(\w+)\//.exec(r.url());
      if (m) sets.add(`${m[1]}/${m[2]}`);
    });
    await page.goto(`${site}/es`);
    await page.locator('#types').scrollIntoViewIfNeeded();
    await page.waitForLoadState('networkidle');
    expect([...sets]).toEqual(['es/usd']);
    // Words for screen readers, in the page's language: the laptop's screens and the phone over it.
    await expect(page.locator('.laptop-view img').first()).toHaveAttribute('alt', /barbero|cola/i);
    await expect(page.locator('.laptop-view img').first()).toHaveAttribute('src', /^\/site\/img\/shots\/es\/usd\//);
    expect(await page.locator('.phone img:visible').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).alt.length > 20))).toBe(true);

    // The tour: the arrows move through the three steps, Esc closes it and the keyboard is back on the link.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('[data-tour]').click();
    const tour = page.locator('#tour');
    await expect(tour).toBeVisible();
    await expect(tour.locator('.tour-step:visible')).toContainText('Paso 1 de 3');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(tour.locator('.tour-step:visible')).toContainText('Paso 3 de 3');
    await expect(tour.locator('[data-start="tour"]')).toBeFocused();
    await expect(tour.locator('[data-tour-next]')).toBeHidden();
    await page.keyboard.press('ArrowLeft');
    await expect(tour.locator('.tour-step:visible')).toContainText('Paso 2 de 3');
    await page.keyboard.press('Escape');
    await expect(tour).toBeHidden();
    await expect(page.locator('[data-tour]')).toBeFocused();
    expect([...sets]).toEqual(['es/usd']);
    expect(errors).toEqual([]);
  });
});

test.describe('for visitors in the UAE', () => {
  test.use({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Dubai' });

  test('"Why salons choose Saloqo" sets Saloqo beside many salon apps, for UAE visitors only', async ({ page }) => {
    await page.goto(`${site}/`);
    const table = page.locator('section.compare table');
    await expect(page.getByRole('heading', { name: 'Why salons choose Saloqo' })).toBeVisible();
    await expect(table.locator('thead th')).toHaveText(['Saloqo', 'Many Salon Apps']);
    await expect(table.locator('tbody tr')).toHaveCount(7);
    await expect(table.getByRole('row', { name: /Each Extra Branch/ })).toContainText('USD 13.99 a month for up to 4 people');
    await expect(table.getByRole('row', { name: /Booking Commission/ })).toContainText('None, ever');
    await outsideUae(page);
    await page.reload();
    await expect(page.locator('section.compare')).toBeHidden();
  });
});
