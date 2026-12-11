// Live homepage checks (website brief Phase 7; global pricing brief of 12 Dec 2026, A5): en/ar/ur at 375 and 1280 px,
// as a visitor in the UAE and one in the UK. Every visitor sees USD, the "coin" headline and the USD pictures; the
// pilot shows only to the UAE visitor (by country, from /api/geo); no "AED" or dirham anywhere on the page.
// Run: node scripts/site/qa-live.cjs  (needs Google Chrome; writes docs/qa/*.jpg and docs/qa/results.json)
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve('docs/qa'); // run from the project folder
const BASE = 'https://www.saloqo.com';
const LANGS = ['en', 'ar', 'ur'];
const WIDTHS = [375, 1280];
const COIN = { en: 'coin', ar: 'قرش', ur: 'سکے' };
const ZONES = [
  { tz: 'Asia/Dubai', key: 'dubai', country: 'AE', pilot: true },
  { tz: 'Europe/London', key: 'london', country: 'GB', pilot: false },
];

const CLS_SCRIPT = `
  window.__cls = 0;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  } catch (e) {}
`;

const read = () => {
  const visible = (el) =>
    !!el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  const hero = document.querySelector('.hero img, [data-hero] img, img[fetchpriority="high"]');
  const shots = [...document.querySelectorAll('img')]
    .filter(visible)
    .map((i) => i.currentSrc || i.src || i.dataset.src || '')
    .filter((s) => s.includes('/shots/'));
  const bar = document.querySelector('.pilot-bar');
  return {
    uae: document.documentElement.getAttribute('data-uae'),
    dir: document.documentElement.getAttribute('dir'),
    headline: document.querySelector('#hero-title')?.innerText.trim(),
    price: document.querySelector('.plan-price')?.innerText.trim(),
    perDay: document.querySelector('[data-testid="landing-per-day"]')?.innerText.trim(),
    hero: hero ? hero.currentSrc || hero.src : null,
    shots: shots.length,
    shotsUsd: shots.filter((s) => s.includes('/usd/')).length,
    aed: /AED|dirham|درهم|درہم|د\.إ/i.test(document.documentElement.outerHTML),
    pilotBar: visible(bar),
    scrollX: document.documentElement.scrollWidth > window.innerWidth,
  };
};

const check = (r, zone, lang) => ({
  price: r.price?.includes('USD') && r.perDay?.includes('USD'),
  screenshots: r.shots > 0 && r.shotsUsd === r.shots,
  noAed: !r.aed,
  headline: r.headline?.includes(COIN[lang]),
  pilotBar: r.pilotBar === zone.pilot,
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  const results = [];
  for (const zone of ZONES)
    for (const lang of LANGS)
      for (const width of WIDTHS) {
        const ctx = await browser.newContext({
          timezoneId: zone.tz,
          viewport: { width, height: width < 768 ? 812 : 900 },
          deviceScaleFactor: 1,
        });
        // The visitor's country, as Vercel's IP lookup would give it (this machine is in the UAE).
        await ctx.route('**/api/geo**', (r) => r.fulfill({ json: { country: zone.country } }));
        await ctx.addInitScript(CLS_SCRIPT);
        const page = await ctx.newPage();
        const errors = [];
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text());
        });
        page.on('pageerror', (e) => errors.push(String(e)));
        const url = `${BASE}${lang === 'en' ? '/' : '/' + lang}?qa=${Date.now()}`;
        for (let attempt = 0; ; attempt++) {
          // This Mac's connection sometimes stalls for 5-20 s before it reaches the site; try again rather than record that.
          try {
            await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
            break;
          } catch (e) {
            if (attempt === 3) throw e;
          }
        }
        await page.waitForTimeout(1500);
        // The site scrolls smoothly; the walk below must land exactly, or full-page shots catch the header mid-way.
        await page.evaluate(() => {
          document.documentElement.style.scrollBehavior = 'auto';
        });
        // Walk down the page so lazy images and late sections load, then come back up.
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 120));
          }
          window.scrollTo(0, 0);
        });
        await page.waitForFunction(() => window.scrollY === 0);
        await page.waitForTimeout(800);
        const before = await page.evaluate(read);
        const cls = await page.evaluate(() => window.__cls);
        const name = `home-${lang}-${width}-${zone.key}`;
        await page.screenshot({
          path: path.join(OUT, `${name}.jpg`),
          fullPage: true,
          type: 'jpeg',
          quality: 70,
        });

        const ok = check(before, zone, lang);
        results.push({ name, url, before, ok, cls: Math.round(cls * 10000) / 10000, errors });
        console.log(
          name,
          JSON.stringify({
            ...ok,
            cls: results.at(-1).cls,
            errors: errors.length,
            rtl: before.dir,
            scrollX: before.scrollX,
          }),
        );
        await ctx.close();
      }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2) + '\n');
})();
