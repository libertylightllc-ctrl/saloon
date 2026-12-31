/**
 * The home page's <head> (website brief 4.2, 4.3): title and description in the page's language, the canonical
 * address, every language version (hreflang), link previews with the large picture, the app, its questions and the
 * company behind it as structured data, the colours and the fonts for the page's script, and Vercel Web Analytics
 * (no cookies).
 */
import { planOffers } from './plans.mjs';
import { readFileSync } from 'node:fs';

import { FAQ_KEYS, faqAnswer, faqQuestion, SOCIAL_ORDER } from './sections-end.mjs';
import { esc, LANGUAGES, pathOf } from './text.mjs';
import { topicData, topicPath } from './topics.mjs';

// Arabic as Facebook names the language as a whole (ar_AR), not one country's (global pricing brief, A1.6).
const OG_LOCALE = { en: 'en_US', ar: 'ar_AR', hi: 'hi_IN', ur: 'ur_PK', es: 'es_ES', fr: 'fr_FR', pt: 'pt_BR' };
/** The colours (src/theme/midnight.json), as CSS variables: --navy-950, --mint, --teal-700 … */
export const TOKENS = JSON.parse(readFileSync(new URL('../../src/theme/midnight.json', import.meta.url), 'utf8'));
export const tokenCss = () =>
  `:root{${Object.entries(TOKENS).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `--${k}:${v}`).join(';')}}`;

const LATIN = 'U+0000-017F,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD';
const DEVANAGARI = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF';
const ARABIC = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200F,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';
const SANS = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const SERIF = 'Georgia,"Times New Roman",serif';

/**
 * The fonts (premium redesign, Part 1), self-hosted (scripts/site/fonts.py), each script's only on its own page:
 * Fraunces headings and Inter text for Latin; IBM Plex Sans Arabic for Arabic; Noto Nastaliq Urdu headings and Noto
 * Sans Arabic text for Urdu; Tiro Devanagari Hindi headings and Noto Sans Devanagari text for Hindi (Latin words in
 * those pages in a small Fraunces and Inter). Prices are in Fraunces everywhere. The Hindi and Urdu fonts hold only the
 * letters their page shows (scripts/site/font-cuts.mjs). Preloaded: Fraunces 400 and Inter 400/600 on the Latin pages,
 * Plex 400/500 on the Arabic page, and the heading cut and the text face (one small file for all weights) on the Hindi
 * and Urdu pages (owner's review, 13 Dec 2026: with only the heading cut preloaded the Hindi page's text moved when its
 * font arrived).
 */
function fonts(lang) {
  const face = (family, file, weight, range) =>
    `@font-face{font-family:"${family}";src:url(/site/fonts/${file}-${weight}.woff2) format("woff2");font-weight:${weight};font-style:normal;font-display:swap${range ? `;unicode-range:${range}` : ''}}`;
  const each = (family, file, weights, range) => weights.map((w) => face(family, file, w, range));
  // One file for weights 400-700 (<file>-var.woff2): the Hindi and Urdu pages' text faces and their Inter.
  const vary = (family, file, range) =>
    `@font-face{font-family:"${family}";src:url(/site/fonts/${file}-var.woff2) format("woff2");font-weight:400 700;font-style:normal;font-display:swap;unicode-range:${range}}`;
  const fraunces = each('Fraunces', 'fraunces-latin', [400, 500], LATIN);
  const inter = each('Inter', 'inter-latin', [400, 500, 600, 700], LATIN);
  const latinMin = [...each('Fraunces', 'fraunces-min', [400, 500], LATIN), vary('Inter', 'inter-min', LATIN)];
  const sets = {
    latin: { faces: [...fraunces, ...inter], body: `"Inter",${SANS}`, head: `"Fraunces",${SERIF}`, preload: ['fraunces-latin-400', 'inter-latin-400', 'inter-latin-600'] },
    hi: {
      faces: [...latinMin, vary('Noto Sans Devanagari', 'noto-deva-hi', DEVANAGARI), face('Tiro Devanagari Hindi', 'tiro-deva-hi', 400, DEVANAGARI)],
      body: `"Inter","Noto Sans Devanagari",${SANS}`,
      head: `"Fraunces","Tiro Devanagari Hindi",${SERIF}`,
      preload: ['tiro-deva-hi-400', 'noto-deva-hi-var'],
    },
    ar: { faces: [face('Fraunces', 'fraunces-latin', 500, LATIN), ...each('Plex', 'plex-arabic', [400, 500, 600, 700])], body: `"Plex",${SANS}`, head: `"Plex",${SANS}`, preload: ['plex-arabic-400', 'plex-arabic-500'] },
    ur: {
      faces: [...latinMin, vary('Noto Sans Arabic', 'noto-arabic-ur', ARABIC), face('Noto Nastaliq Urdu', 'nastaliq-ur', 500, ARABIC)],
      body: `"Inter","Noto Sans Arabic",${SANS}`,
      head: `"Fraunces","Noto Nastaliq Urdu",${SERIF}`,
      preload: ['nastaliq-ur-500', 'noto-arabic-ur-var'],
    },
  };
  const set = sets[lang] ?? sets.latin;
  const preload = set.preload.map((f) => `<link rel="preload" href="/site/fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('');
  const vars = `--font-body:${set.body};--font-head:${set.head};--font-price:"Fraunces",${SERIF}`;
  return { css: `${set.faces.join('')}:root{${vars}}`, preload, faces: set.faces.join(''), vars };
}

/** One language's fonts, and every colour and font name as CSS variables, for the footer on its own (page.mjs). */
export function siteTokens(lang) {
  const { faces, vars } = fonts(lang);
  return { faces, vars: `${tokenCss().replace(/^:root\{|\}$/g, '')};${vars}` };
}

/** The languages as schema.org's `availableLanguage` names them (English names). */
const LANGUAGE_NAMES = { en: 'English', ar: 'Arabic', hi: 'Hindi', ur: 'Urdu', es: 'Spanish', fr: 'French', pt: 'Portuguese' };

/**
 * Who Saloqo is, for search engines and AI assistants (website fixes of 12 Dec 2026, C1): the support email (Console →
 * Settings → Company, else the app's own), the WhatsApp number (Console → Settings → Contact; left out when the build
 * could not read it), the city from src/config/site.json and the social profiles set there.
 */
export function organization(c) {
  const email = c.company?.support_email || c.brand.supportEmail;
  const telephone = (c.whatsappDigits ?? '').length >= 8 ? `+${c.whatsappDigits}` : null;
  const place = c.site.organization ?? {};
  const sameAs = SOCIAL_ORDER.map((k) => c.site.social?.[k]).concat(c.site.sameAsOnly ?? []).filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: c.brand.appName,
    url: `${c.brand.website}/`,
    logo: `${c.brand.website}/icons/icon-512.png`,
    email,
    ...(telephone ? { telephone } : {}),
    ...(place.addressLocality ? { address: { '@type': 'PostalAddress', addressLocality: place.addressLocality, addressCountry: place.addressCountry } } : {}),
    contactPoint: [
      { '@type': 'ContactPoint', contactType: 'sales', ...(telephone ? { telephone } : {}), email, availableLanguage: LANGUAGES.map((l) => LANGUAGE_NAMES[l.code]) },
    ],
    ...(sameAs.length ? { sameAs } : {}),
  };
}

function structuredData(c, url) {
  // USD offers, for every country (global pricing brief of 12 Dec 2026, A1.6): the standard price of each plan.
  const offers = c.plans
    ? planOffers(c, url)
    : c.prices
    ? [{ '@type': 'Offer', price: (c.prices.baseMinor / 100).toFixed(2), priceCurrency: c.prices.currency, description: c.t('auth.landing.pricing.per', { people: c.prices.people }) }]
    : undefined;
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: c.brand.appName,
    url,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: c.lang,
    description: c.t('meta.welcome.description'),
    image: `${c.brand.website}/og-image.jpg`,
    ...(offers ? { offers } : {}),
    featureList: c.t('auth.landing.pricing.trial'),
    publisher: { '@type': 'Organization', name: c.brand.appName, url: `${c.brand.website}/` },
  };
  // The questions for search engines, with the USD prices the page shows.
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_KEYS.map((k) => ({ '@type': 'Question', name: faqQuestion(c, k), acceptedAnswer: { '@type': 'Answer', text: faqAnswer(c, k, c.prices) } })),
  };
  const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json(app)}</script><script type="application/ld+json">${json(organization(c))}</script><script type="application/ld+json" id="faq-jsonld">${json(faq)}</script>`;
}

/** Google Search Console's ownership check (Search Console brief, A1): the token from src/config/site.json, on every
 *  language's home page, in the HTML the server sends (Google reads it without running the page's script). */
const verification = (token) =>
  /^[A-Za-z0-9_-]{20,100}$/.test(token ?? '') ? `\n<meta name="google-site-verification" content="${token}" />` : '';

export function head(c, css, earlyScript) {
  // Its own address, title and description for each page about one kind of salon (topics.mjs), in English only: no other language versions to name.
  const path = c.topic ? () => topicPath(c.topic) : pathOf;
  const url = `${c.brand.website}${path(c.lang)}`;
  const title = c.topic?.title ?? c.t('meta.welcome.title');
  const description = c.topic?.description ?? c.t('meta.welcome.description');
  const f = fonts(c.lang);
  const alternates = (c.topic ? [] : [...LANGUAGES.map((l) => [l.code, l.code]), ['x-default', 'en']])
    .map(([hreflang, code]) => `<link rel="alternate" hreflang="${hreflang}" href="${c.brand.website}${path(code)}">`)
    .join('');
  const ogAlternates = LANGUAGES.filter((l) => !c.topic && l.code !== c.lang).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l.code]}">`).join('');
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${alternates}${verification(c.site?.googleSiteVerification)}
<meta name="theme-color" content="${TOKENS['navy-950']}">
<link rel="icon" href="/favicon.ico">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(c.brand.appName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${OG_LOCALE[c.lang]}">${ogAlternates}
<meta property="og:image" content="${c.brand.website}/og-image.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(c.t('auth.landing.headline'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${c.brand.website}/og-image.jpg">
${f.preload}
<script>${earlyScript}</script>
<style>${tokenCss()}${f.css}${css}</style>
${c.topic ? topicData(c, c.topic, url) : structuredData(c, url)}
</head>`;
}
