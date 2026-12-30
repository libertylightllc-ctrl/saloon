/**
 * The website's home page as real HTML (website brief 4.1–4.5), run after `expo export -p web`:
 *
 *   node scripts/site/build.mjs [dist]
 *
 * - the app's page moves to dist/spa.html: vercel.json serves it for every app address, and at "/" to anyone with
 *   the `sq_in` cookie (set by the app when signed in), so signed-in owners still land in the app;
 * - dist/site/<lang>.html: the home page in each language (served at "/", "/ar", "/hi", …), built from the app's own
 *   words and today's prices; its pictures and fonts go to dist/site/;
 * - dist/site/<topic>.html: the pages about one kind of salon (scripts/site/topics.mjs);
 * - dist/sitemap.xml (each page with the day its content last changed, scripts/site/lastmod.mjs), dist/robots.txt and
 *   dist/llms.txt (scripts/site/llms.mjs);
 * - dist/site/{contact,privacy,terms}.html (the app's page with their own title), dist/site/{sign-in,sign-up,console}.html
 *   (the same, not to be listed), dist/site/private-*.html (customers' private pages, with their own icon) and dist/404.html (scripts/site/pages.mjs);
 * - dist/site/font-text.json: the letters the Hindi and Urdu font cuts need (scripts/site/font-cuts.mjs); the build stops
 *   when a cut lacks one.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { bootShellScript, shellAssets, shellWords, withBootShell } from './bootShell.mjs';
import { checkFontCuts } from './font-cuts.mjs';
import { appPageContent, datesFor, fingerprint, liveDates } from './lastmod.mjs';
import { llmsText } from './llms.mjs';
import { renderPage } from './page.mjs';
import { checkRoutes, consolePage, notFoundPage, privatePage, STATIC_PAGES, UNLISTED_PAGES, withMeta, withNoindex } from './pages.mjs';
import { lowerPath, planSet } from './plans.mjs';
import { SOCIAL_ORDER } from './sections-end.mjs';
import { LANGUAGES, pathOf, translator } from './text.mjs';
import { checkTopicRoutes, topicPath, TOPICS } from './topics.mjs';
import { versionOf, withVersion } from './version.mjs';

const root = process.cwd();
const dist = resolve(root, process.argv[2] ?? 'dist');
const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));

/** The same settings Expo reads for a production build (as scripts/check-web-env.mjs); real variables win. */
function env(key) {
  const fromFiles = {};
  for (const file of ['.env', '.env.production', '.env.local', '.env.production.local']) {
    if (!existsSync(join(root, file))) continue;
    for (const line of readFileSync(join(root, file), 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) fromFiles[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
  return (process.env[key] ?? fromFiles[key] ?? '').trim();
}


/** A public database function's answer, or null (with a warning) when it cannot be read. */
async function publicRpc(url, key, fn, missing) {
  if (!url || !key) return null;
  try {
    const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(`Website: no ${fn} from ${url} (${error.message}); ${missing}.`);
    return null;
  }
}

function copyDir(from, to, pick = () => true) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) if (pick(name)) copyFileSync(join(from, name), join(to, name));
}

/** The sitemap (Search Console brief): every page with the day its content last changed (`dates`, by address). */
function sitemap(website, dates, lower) {
  const lastmod = (path) => dates[path].lastmod;
  const alternates = LANGUAGES.map((l) => `<xhtml:link rel="alternate" hreflang="${l.code}" href="${website}${pathOf(l.code)}"/>`).join('');
  const home = LANGUAGES.map(
    // The sitemap's own fields first, in the order its schema lists them; the language links after them.
    (l) => `<url><loc>${website}${pathOf(l.code)}</loc><lastmod>${lastmod(pathOf(l.code))}</lastmod><changefreq>weekly</changefreq><priority>${l.code === 'en' ? '1.0' : '0.9'}</priority>${alternates}<xhtml:link rel="alternate" hreflang="x-default" href="${website}/"/></url>`,
  );
  const low = lower
    ? LANGUAGES.map((l) => `<url><loc>${website}${lowerPath(l.code)}</loc><lastmod>${lastmod(lowerPath(l.code))}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority>${LANGUAGES.map((a) => `<xhtml:link rel="alternate" hreflang="${a.code}" href="${website}${lowerPath(a.code)}"/>`).join('')}</url>`)
    : [];
  const legal = ['/privacy', '/terms', '/contact'].map((p) => `<url><loc>${website}${p}</loc><lastmod>${lastmod(p)}</lastmod><changefreq>monthly</changefreq><priority>0.3</priority></url>`);
  // The pages about one kind of salon (topics.mjs): English only, so no language links.
  const topics = TOPICS.map((x) => `<url><loc>${website}${topicPath(x)}</loc><lastmod>${lastmod(topicPath(x))}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...home, ...topics, ...low, ...legal].join('\n')}\n</urlset>\n`;
}

/** Search engines read the home page in every language, the legal pages and the salons' booking pages; not the app.
 *  Everything else is closed ("Disallow: /"), so every new public page or file needs its line here: the sitemap
 *  (Search Console brief) and /llms.txt (website fixes of 12 Dec 2026, E2) were blocked until they had one. */
function robots(website, lower) {
  const allow = ['/$', ...TOPICS.map((x) => `${topicPath(x)}$`), ...(lower ? LANGUAGES.map((l) => `${lowerPath(l.code)}$`) : []), ...LANGUAGES.filter((l) => l.code !== 'en').map((l) => `/${l.code}$`), '/welcome$', '/b/', '/privacy$', '/terms$', '/sign-up$', '/sign-in$', '/contact$', '/site/', '/_expo/', '/assets/', '/og-image.jpg', '/favicon.ico', '/icons/', '/manifest.webmanifest', '/sitemap.xml$', '/llms.txt$'];
  return `User-agent: *\n${allow.map((p) => `Allow: ${p}`).join('\n')}\nDisallow: /\n\nSitemap: ${website}/sitemap.xml\n`;
}

async function main() {
  const index = join(dist, 'index.html');
  const spa = join(dist, 'spa.html');
  if (existsSync(index)) renameSync(index, spa);
  else if (!existsSync(spa)) throw new Error(`No ${index}: run "expo export -p web" first.`);
  // The instant first screen for the sign-in page and booking links (scripts/site/bootShell.mjs), copied from the
  // app's own fonts and logo: only in an app build (the website's tests build its pages without one).
  if (existsSync(join(dist, 'assets'))) {
    writeFileSync(spa, withBootShell(readFileSync(spa, 'utf8'), bootShellScript(shellAssets(dist), shellWords(root))));
    // Pages that stay open over an update compare this with the page they run (src/features/update).
    const version = versionOf(readFileSync(spa, 'utf8'));
    writeFileSync(spa, withVersion(readFileSync(spa, 'utf8'), version));
    writeFileSync(join(dist, 'version.json'), `${JSON.stringify({ version })}\n`);
  }

  const brand = read('src/config/brand.json');
  const site = { ...read('src/config/site.json'), supportEmail: brand.supportEmail };
  const supabase = { url: env('EXPO_PUBLIC_SUPABASE_URL'), key: env('EXPO_PUBLIC_SUPABASE_ANON_KEY') };
  // "auto" (local development) is the local database next to the page, as src/lib/supabase.ts resolves it.
  const api = { url: !supabase.url || supabase.url === 'auto' ? 'http://127.0.0.1:54321' : supabase.url.replace(/\/$/, ''), key: supabase.key };
  // The price list (Console → Settings → Prices, still-open brief Part 2.1), the logins a branch includes and a new
  // salon's free days. Without them the page leaves the price out.
  const row = await publicRpc(api.url, api.key, 'price_list', 'the pages are built without prices');
  // The pilot as visitors see it (full update, Phase 6): its days, size and places left; null leaves it out.
  const pilot = await publicRpc(api.url, api.key, 'pilot_status', 'the pilot is left out');
  // The WhatsApp number and message (owner's fix list A4); the page reads them again when it opens.
  const contact = await publicRpc(api.url, api.key, 'site_contact', 'WhatsApp waits for the page to read it');
  // The company behind Saloqo (still-open brief, Part 1.2); the page reads it again when it opens.
  const company = await publicRpc(api.url, api.key, 'site_company', 'the company line waits for the page to read it');
  const year = new Date().getFullYear();

  mkdirSync(join(dist, 'site'), { recursive: true });
  const prints = {};
  const pages = {};
  for (const { code } of LANGUAGES) {
    const html = renderPage({ root, lang: code, row, pilot, contact, company, api, brand, site, supabase, year });
    writeFileSync(join(dist, 'site', `${code}.html`), html);
    pages[code] = html;
    prints[pathOf(code)] = fingerprint(html);
    console.log(`Website: ${pathOf(code)} → site/${code}.html (${Math.round(html.length / 1024)} KB)`);
  }
  // The lower prices' own page in each language (22 Dec 2026), while the new plans are on sale.
  const lower = Boolean(planSet(row)?.countries.length);
  if (lower) {
    for (const { code } of LANGUAGES) {
      const html = renderPage({ root, lang: code, row, pilot, contact, company, api, brand, site, supabase, year, lowerPage: true });
      writeFileSync(join(dist, 'site', `lower-prices-${code}.html`), html);
      pages[code] += html;
      prints[lowerPath(code)] = fingerprint(html);
    }
  }
  // The pages about one kind of salon (owner, 29 Dec 2026), in English.
  checkTopicRoutes(read('vercel.json'));
  for (const topic of TOPICS) {
    const html = renderPage({ root, lang: 'en', row, pilot, contact, company, api, brand, site, supabase, year, topic });
    writeFileSync(join(dist, 'site', `${topic.path}.html`), html);
    prints[topicPath(topic)] = fingerprint(html);
  }
  const en = read('src/locales/en.json');
  for (const page of ['privacy', 'terms', 'contact']) prints[`/${page}`] = fingerprint(appPageContent(page, en, brand, site));
  copyDir(join(root, 'assets', 'site'), join(dist, 'site', 'img'), (n) => n.endsWith('.webp'));
  // The app pictures, one USD set per language (full update, Phase 4; global pricing brief of 12 Dec 2026, A1.5).
  cpSync(join(root, 'assets', 'site', 'shots'), join(dist, 'site', 'img', 'shots'), { recursive: true });
  copyDir(join(root, 'assets', 'site', 'fonts'), join(dist, 'site', 'fonts'));
  // The logo kit, web-sized (scripts/site/brand.py), for the header and footer.
  if (existsSync(join(root, 'assets', 'site', 'brand'))) copyDir(join(root, 'assets', 'site', 'brand'), join(dist, 'site', 'brand'));
  const dates = datesFor(prints, await liveDates(brand.website), new Date().toISOString().slice(0, 10));
  writeFileSync(join(dist, 'site', 'lastmod.json'), `${JSON.stringify(dates, null, 1)}\n`);
  writeFileSync(join(dist, 'sitemap.xml'), sitemap(brand.website, dates, lower));
  writeFileSync(join(dist, 'robots.txt'), robots(brand.website, lower));
  writeFileSync(join(dist, 'llms.txt'), llmsText({ brand, site, row, pilot, contact, company, socialOrder: SOCIAL_ORDER }));

  // Contact, privacy and terms with their own title in the HTML; "not found" for any other address (Phase 5).
  checkRoutes(join(root, 'app'), read('vercel.json'));
  const t = translator(root, 'en');
  const app = readFileSync(spa, 'utf8');
  for (const page of STATIC_PAGES) {
    const meta = { title: t(`meta.${page}.title`), description: t(`meta.${page}.description`), url: `${brand.website}/${page}` };
    writeFileSync(join(dist, 'site', `${page}.html`), withMeta(app, meta));
  }
  for (const [page, key] of Object.entries(UNLISTED_PAGES)) {
    // The console has no description of its own: the app's general one stays.
    const description = key === 'console' ? null : t(`meta.${key}.description`);
    writeFileSync(join(dist, 'site', `${page}.html`), withNoindex(app, { title: t(`meta.${key}.title`), description, url: `${brand.website}/${page}` }));
  }
  writeFileSync(join(dist, 'site', 'console-address.html'), consolePage(app));
  for (const page of read('src/config/privatePages.json')) writeFileSync(join(dist, 'site', `private-${page.path}.html`), privatePage(app, page));
  const notFoundTexts = Object.fromEntries(LANGUAGES.map(({ code }) => {
    const own = translator(root, code);
    return [code, { title: own('notFound.title'), body: own('notFound.body'), home: own('notFound.home'), metaTitle: own('meta.notFound.title'), nav: own('language.title') }];
  }));
  writeFileSync(join(dist, '404.html'), notFoundPage({ texts: notFoundTexts, brand }));

  // The Hindi and Urdu fonts hold only the letters those pages show (scripts/site/font-cuts.mjs).
  const missing = checkFontCuts(root, dist, pages);
  if (missing.length) {
    throw new Error(`Website: the Hindi/Urdu font cuts lack letters the pages show: ${missing.join('; ')}. Run python3 scripts/site/fonts.py <Google Fonts folder> after this build (it reads dist/site/font-text.json), then build again.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
