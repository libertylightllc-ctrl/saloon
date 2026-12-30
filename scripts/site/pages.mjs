/**
 * The app's pages that search engines read, and "not found" (full update, Phase 5).
 * - /contact, /privacy and /terms: the app's page with that page's own title and description already in the HTML
 *   (the app then shows the page as usual and keeps the title in the visitor's language).
 * - /sign-in, /sign-up and /console (website fixes of 12 Dec 2026, B): the app's page with its own title, asked not to be
 *   listed ("noindex, follow") and with no canonical address (pointing them at the home page sent mixed signals);
 *   robots.txt still lets search engines read /sign-in and /sign-up, so they see the "noindex".
 * - 404.html: what Vercel answers, with a real 404, for any address that is not one of the app's pages (vercel.json
 *   lists them); not listed by search engines. `checkRoutes` stops the build when a screen in app/ is missing from
 *   that list, so a new screen can never answer "not found".
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { TOKENS } from './head.mjs';
import { esc, LANGUAGES, pathOf } from './text.mjs';

export const STATIC_PAGES = ['contact', 'privacy', 'terms'];

/** The app pages with their own title that are not to be listed, and the texts they take (meta.<key>). */
export const UNLISTED_PAGES = { 'sign-in': 'signIn', 'sign-up': 'signUp', console: 'console' };

/** The app's page with `title`, `description` and its own address in <head> (replaced where the tag exists). */
export function withMeta(spa, { title, description, url }) {
  const set = (html, pattern, value) => (value == null ? html : html.replace(pattern, (_, a, b) => `${a}${esc(value)}${b}`));
  let html = spa.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = set(html, /(<meta name="description" content=")[^"]*(")/, description);
  html = set(html, /(<link rel="canonical" href=")[^"]*(")/, url);
  html = set(html, /(<meta property="og:title" content=")[^"]*(")/, title);
  html = set(html, /(<meta property="og:description" content=")[^"]*(")/, description);
  html = set(html, /(<meta property="og:url" content=")[^"]*(")/, url);
  html = set(html, /(<meta name="twitter:title" content=")[^"]*(")/, title);
  return set(html, /(<meta name="twitter:description" content=")[^"]*(")/, description);
}

/** The app's page as `withMeta` makes it, asked not to be listed and with no canonical address. */
export function withNoindex(spa, meta) {
  const html = withMeta(spa, meta).replace(/\s*<link rel="canonical"[^>]*>/, '');
  return html.replace(/<\/title>/, () => '</title>\n    <meta name="robots" content="noindex, follow" />');
}

/**
 * A customer's private page (src/config/privatePages.json): the app's page with that page's own title, icon name and
 * manifest already in the HTML. An iPhone reads them as the page arrives, before any script: with the app's own, "Add
 * to Home Screen" made an icon called Saloqo that opened the sign-in page. The manifest has no start address, so the
 * icon opens the page it was made from; the link itself is in no file. One file per kind of page, the same for everyone.
 */
export function privatePage(spa, { name, manifest, icon }) {
  const swap = (html, pattern, value) => {
    if (!pattern.test(html)) throw new Error(`Private pages: ${pattern} is not in the app's page.`);
    return html.replace(pattern, (_, a, b) => `${a}${esc(value)}${b}`);
  };
  let html = swap(spa, /(<title>)[^<]*(<\/title>)/, name);
  html = swap(html, /(<link rel="manifest" href=")[^"]*(")/, manifest);
  html = swap(html, /(<meta name="apple-mobile-web-app-title" content=")[^"]*(")/, name);
  if (icon) html = swap(html, /(<link rel="apple-touch-icon" href=")[^"]*(")/, icon);
  // Not the home page's address, which a phone may take for this page's own.
  return html.replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/\s*<meta property="og:url"[^>]*>/, '');
}

/**
 * The Console's own address, console.saloqo.com (vercel.json sends every page there to this one): its own name, icon and manifest,
 * so "Add to Home Screen" makes the icon "Saloqo Console"; never listed.
 */
export const consolePage = (spa) =>
  privatePage(spa, { name: 'Saloqo Console', manifest: '/console.webmanifest', icon: '/icons/console-apple-touch-icon.png' }).replace(
    /<\/title>/,
    () => '</title>\n    <meta name="robots" content="noindex, nofollow" />',
  );

/**
 * The "not found" page: plain, in the site's colours, in the visitor's language (Batch 2, item 9, approved 14 Dec 2026).
 * It holds the words of all 7 languages (`texts`: code → { title, body, home, metaTitle, nav }) and shows English
 * until its script picks one: the language in the address (/ar/… is Arabic), else the language chosen on the site
 * before (settings.language, as the home page keeps it), else the phone's language, else English. Arabic and Urdu
 * read right to left. Search engines get the English page with a real 404, not to be listed.
 */
export function notFoundPage(c) {
  const en = c.texts.en;
  const langs = LANGUAGES.map((l) => `<a href="${pathOf(l.code)}" lang="${l.code}">${esc(l.name)}</a>`).join('');
  const rtl = LANGUAGES.filter((l) => l.rtl).map((l) => l.code);
  // Inside <script>: "<" written as \u003c so no text can close the tag.
  const data = JSON.stringify({ texts: c.texts, rtl, codes: LANGUAGES.map((l) => l.code) }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(en.metaTitle)}</title>
<link rel="icon" href="/favicon.ico">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:${TOKENS['navy-950']};color:#fff;font:400 16px/24px system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center}main{max-width:420px;display:flex;flex-direction:column;align-items:center;gap:16px}h1{margin:0;font-size:28px;line-height:36px}p{margin:0;color:${TOKENS['on-dark-body']}}.go{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:8px 24px;box-sizing:border-box;max-width:100%;border-radius:10px;background:${TOKENS.mint};color:${TOKENS['navy-950']};font-weight:600;text-decoration:none}nav{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 16px}nav a{color:${TOKENS.mint}}:lang(ur) h1,:lang(ur) p,:lang(ur) .go{line-height:1.9}:focus-visible{outline:3px solid #7FE0D2;outline-offset:2px}</style>
</head>
<body>
<main>
<img src="/site/img/mark-72.webp" width="56" height="56" alt="${esc(c.brand.appName)}">
<h1 id="t">${esc(en.title)}</h1>
<p id="b">${esc(en.body)}</p>
<a class="go" id="h" href="/">${esc(en.home)}</a>
<nav id="n" aria-label="${esc(en.nav)}">${langs}</nav>
</main>
<script>
(function () {
  var d = ${data};
  var pick = function (code) {
    code = String(code || '').toLowerCase().split(/[-_]/)[0];
    return d.codes.indexOf(code) >= 0 ? code : null;
  };
  var first = location.pathname.split('/')[1];
  var lang = first && pick(first) === first ? first : null;
  if (!lang) {
    try { lang = pick(window.localStorage.getItem('settings.language')); } catch (e) {}
  }
  var wanted = navigator.languages || [navigator.language];
  for (var i = 0; !lang && i < wanted.length; i++) lang = pick(wanted[i]);
  lang = lang || 'en';
  if (lang === 'en') return;
  var x = d.texts[lang];
  var root = document.documentElement;
  root.lang = lang;
  root.dir = d.rtl.indexOf(lang) >= 0 ? 'rtl' : 'ltr';
  document.title = x.metaTitle;
  document.getElementById('t').textContent = x.title;
  document.getElementById('b').textContent = x.body;
  var home = document.getElementById('h');
  home.textContent = x.home;
  home.setAttribute('href', '/' + lang);
  home.setAttribute('lang', lang);
  document.getElementById('n').setAttribute('aria-label', x.nav);
})();
</script>
</body>
</html>
`;
}

/** Every screen in app/ as an address with sample values ("customers/[id]" → "customers/x1"). */
export function appRoutes(appDir) {
  const out = [];
  const walk = (dir, parts) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full, /^\(.*\)$/.test(name) ? parts : [...parts, name]);
      } else if (/\.tsx$/.test(name) && !/^[_+]/.test(name) && !/\.web\.tsx$/.test(name)) {
        // (welcome.web.tsx is the web's side of welcome.tsx: one address)
        const base = name.replace(/\.tsx$/, '');
        out.push([...parts, ...(base === 'index' ? [] : [base])].map((p) => p.replace(/^\[.*\]$/, 'x1')).join('/'));
      }
    }
  };
  walk(appDir, []);
  return [...new Set(out)];
}

/** Stops the build when vercel.json's list of app pages misses a screen in app/. */
export function checkRoutes(appDir, vercel) {
  const rule = vercel.rewrites.find((r) => r.destination === '/spa.html' && r.source.startsWith('/:route('));
  if (!rule) throw new Error('vercel.json: no "/:route(…)" rewrite to /spa.html');
  const pattern = new RegExp(`^(?:${rule.source.slice('/:route('.length, -1)})$`);
  const missing = appRoutes(appDir).filter((r) => r && !pattern.test(r));
  if (missing.length) throw new Error(`vercel.json does not list these app pages (they would answer 404): ${missing.join(', ')}`);
}
