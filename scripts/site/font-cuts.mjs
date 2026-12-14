/**
 * The Hindi and Urdu pages' fonts, cut to the letters they show (owner's review of the redesign, 13 Dec 2026: those
 * pages scored 77–79 on Lighthouse speed because their fonts were large):
 *
 * - the heading faces (Tiro Devanagari Hindi, Noto Nastaliq Urdu) hold only the letters of that page's headings;
 * - the text faces (Noto Sans Devanagari, Noto Sans Arabic) hold only the letters of that language's words;
 * - a small Inter and Fraunces carry the Latin words of those two pages (scripts/site/fonts.py).
 *
 * Every build writes dist/site/font-text.json (the letters each cut needs) and stops when a cut lacks one, so a new
 * heading or word never shows in a stand-in font: then run `python3 scripts/site/fonts.py <Google Fonts folder>`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Each cut page: its script's letters, and the cut files (assets/site/fonts/<name>-<weight>.woff2). */
export const CUTS = {
  hi: { script: /[ऀ-ॿ᳐-᳹꠰-꠹꣠-ꣿ]/u, heading: 'tiro-deva-hi', text: 'noto-deva-hi' },
  ur: { script: /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﻼ]/u, heading: 'nastaliq-ur', text: 'noto-arabic-ur' },
};

// The elements in the heading face (site.css: .t-hero, .t-section and the step numbers).
const HEADING = /<(h1|h2|span)\b[^>]*\bclass="(?:[^"]*\s)?(?:t-hero|t-section|num)(?:\s[^"]*)?"[^>]*>([\s\S]*?)<\/\1>/g;
const letters = (text, script) => [...new Set([...text].filter((ch) => script.test(ch)))].sort().join('');

/** The letters the cuts need on the page in `lang`: its headings, and its whole page plus every word of its language. */
export function fontText(lang, html, words) {
  const { script } = CUTS[lang];
  const headings = [...html.matchAll(HEADING)].map((m) => m[2].replace(/<[^>]+>/g, '')).join(' ');
  return { headings: letters(headings, script), text: letters(html + words, script) };
}

/**
 * Writes dist/site/font-text.json for the cut pages and returns what the cuts lack (an empty list when nothing).
 * `pages` maps a language to its built HTML.
 */
export function checkFontCuts(root, dist, pages) {
  const needs = {};
  for (const lang of Object.keys(CUTS)) {
    // The app's list of time zone cities (zoneCities, 422 names from CLDR) never shows on the website.
    const { zoneCities: _cities, ...words } = JSON.parse(readFileSync(join(root, 'src', 'locales', `${lang}.json`), 'utf8'));
    needs[lang] = fontText(lang, pages[lang], JSON.stringify(words));
  }
  writeFileSync(join(dist, 'site', 'font-text.json'), `${JSON.stringify(needs, null, 1)}\n`);
  const file = join(root, 'assets', 'site', 'fonts', 'cuts.json');
  if (!existsSync(file)) return ['assets/site/fonts/cuts.json is missing'];
  const cuts = JSON.parse(readFileSync(file, 'utf8'));
  const problems = [];
  for (const [lang, { heading, text }] of Object.entries(CUTS)) {
    for (const [name, need] of [[heading, needs[lang].headings], [text, needs[lang].text]]) {
      const missing = [...need].filter((ch) => !(cuts[name] ?? '').includes(ch));
      if (missing.length) problems.push(`${name} lacks ${missing.join(' ')} (${missing.map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase()}`).join(' ')})`);
    }
  }
  return problems;
}
