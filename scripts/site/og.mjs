/**
 * The link-preview picture (website brief 4.3; premium redesign of 12 Dec 2026, Part 2): 1200 × 630 on navy, the light
 * logo from the logo kit, the headline in Fraunces and "saloqo.com" in mint. No amount or currency (global pricing
 * brief of 12 Dec 2026, A1.2). Drawn by Chrome from the site's own fonts; run again only when the headline or the logo
 * changes:
 *
 *   node scripts/site/og.mjs   → public/og-image.jpg
 */
import { chromium } from '@playwright/test';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { TOKENS } from './head.mjs';
import { translator } from './text.mjs';

const root = process.cwd();
const t = translator(root, 'en');
const file = (p) => pathToFileURL(join(root, p)).href;
const logo = 'brand-kit/saloqo-logo-horizontal-light.png';
if (!existsSync(join(root, logo))) throw new Error(`${logo} is missing: unzip the logo kit into brand-kit/ first.`);
const face = (family, name, w) => `@font-face{font-family:${family};src:url(${file(`assets/site/fonts/${name}.woff2`)});font-weight:${w}}`;

const html = `<!doctype html><html><head><style>
${face('Fraunces', 'fraunces-latin-400', 400)}${face('Inter', 'inter-latin-400', 400)}${face('Inter', 'inter-latin-500', 500)}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:${TOKENS['navy-950']};color:${TOKENS['on-dark']};font-family:Inter,sans-serif}
.card{box-sizing:border-box;height:100%;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between}
.logo{display:block;height:64px;width:auto;align-self:flex-start}
h1{margin:0;max-width:960px;text-wrap:balance;font-family:Fraunces,serif;font-weight:400;font-size:84px;line-height:1.05;letter-spacing:-0.02em}
.foot{display:flex;align-items:center;justify-content:space-between;border-top:1px solid ${TOKENS['line-dark']};padding-top:28px;font-size:26px}
.url{color:${TOKENS.mint};font-weight:500}
.made{color:${TOKENS['on-dark-muted']}}
</style></head><body><div class="card">
<img class="logo" src="${file(logo)}" alt="">
<h1>${t('auth.landing.headline')}</h1>
<div class="foot"><span class="url">saloqo.com</span><span class="made">${t('auth.landing.salonSoftware')} · ${t('auth.landing.footer.madeIn', { place: t('auth.landing.place.dubai') })}</span></div>
</div></body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// From a file next to the pictures: a page from setContent may not read local files.
const draft = join(root, 'assets', 'site', '.og-draft.html');
writeFileSync(draft, html);
await page.goto(pathToFileURL(draft).href, { waitUntil: 'load' });
rmSync(draft);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, 'public', 'og-image.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
console.log(`public/og-image.jpg: ${readFileSync(join(root, 'public', 'og-image.jpg')).length} bytes`);
