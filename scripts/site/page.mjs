/**
 * One language's home page as a complete HTML document (website brief 4.1, 4.2): real text for search engines and a
 * fast first screen, with no app code. The sections mirror src/features/landing; build.mjs writes one per language.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compare } from './compare.mjs';
import { head } from './head.mjs';
import { icon } from './icons.mjs';
import { faq, finalCall, floating, footer, pricing, steps, trust, types } from './sections-end.mjs';
import { button, factsStrip, features, hero, HERO_SIZES, keep, owners, proof, siteHeader, video } from './sections-top.mjs';
import { pilotBar, pilotSection } from './pilot.mjs';
import { lowerPrices, onLowerPage, planScript, planSet } from './plans.mjs';
import { shotUrl, tour } from './shots.mjs';
import { LANGUAGES, lengthOffer, money, translator } from './text.mjs';
import { onTopicPage, topicMain } from './topics.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const minify = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '');
const CSS = minify(['site.css', 'tour.css', 'pilot.css', 'topics.css'].map((f) => readFileSync(join(here, f), 'utf8')).join('\n'));
const CLIENT = readFileSync(join(here, 'client.js'), 'utf8');

/**
 * Runs first, in <head>:
 * - marks the page as having its script (`html.js`: the phone's "show more" buttons, site.css);
 * - a sign-in link (email confirmation, Google) comes back to "/" with its details in the address: on to the app,
 *   which signs the person in;
 * - someone signed in on this device who opens "/" goes into the app (the `sq_in` cookie tells Vercel to serve the app
 *   at "/"; once per tab, so a stale session cannot loop). The language pages (/ar, /ur …) stay the website for them
 *   too: they are what people share and what Google shows (Arafath's answers to the A-to-Z report, 14 Dec 2026);
 * - "/" opens in the visitor's language (their earlier choice, else their device's), as the app picks it;
 * - whether the visitor is in the UAE (`data-uae`, for the pilot and the emirates line only; prices are USD for
 *   everyone, global pricing brief of 12 Dec 2026, A1): a guess from the time zone until /api/geo answers with the
 *   country. The old stored currency choice is cleared; the hero's largest picture starts loading at once;
 * - Vercel Web Analytics only on a real address (a server on this computer has no /_vercel/).
 */
const early = (lang, lower = false, stay = false) => `(function(){var d=document.documentElement,s=null;d.classList.add('js');try{s=localStorage}catch(e){}
if(/(^|[#&])(access_token|error_description|error)=/.test(location.hash)||/[?&](code|token_hash)=/.test(location.search)){location.replace('/auth-callback'+location.search+location.hash);return}
try{if(s&&location.pathname==='/')for(var i=0;i<s.length;i++){if(/^sb-.+-auth-token$/.test(s.key(i))){if(!sessionStorage.getItem('sq.toApp')){sessionStorage.setItem('sq.toApp','1');document.cookie='sq_in=1; path=/; max-age=31536000; samesite=lax; secure';location.replace('/');return}break}}}catch(e){}
var codes=${JSON.stringify(LANGUAGES.map((l) => l.code))};
if(${JSON.stringify(stay ? '' : lang)}==='en'){var want=null;try{want=s&&s.getItem('settings.language')}catch(e){}if(!want){var l=navigator.languages||[navigator.language];for(var j=0;j<l.length;j++){var c=String(l[j]||'').slice(0,2).toLowerCase();if(codes.indexOf(c)>=0){want=c;break}}}if(want&&want!=='en'&&codes.indexOf(want)>=0){location.replace('/'+want+${JSON.stringify(lower ? '/lower-prices' : '')}+location.search+location.hash);return}}
try{s&&s.removeItem('sq.currency')}catch(e){}
var z='';try{z=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}d.setAttribute('data-uae',z==='Asia/Dubai'?'1':'0');
${lower ? '' : `var p=document.createElement('link');p.rel='preload';p.as='image';p.href=${JSON.stringify(shotUrl(lang, 'ladies-home.webp'))};p.setAttribute('imagesrcset',${JSON.stringify(`${shotUrl(lang, 'ladies-home-360.webp')} 360w, ${shotUrl(lang, 'ladies-home.webp')} 600w`)});p.setAttribute('imagesizes',${JSON.stringify(HERO_SIZES)});p.setAttribute('fetchpriority','high');document.head.appendChild(p);`}
window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)};
if(!/^(localhost|127\\.|\\[::1\\]|10\\.|192\\.168\\.)|\\.local$/.test(location.hostname)){var a=document.createElement('script');a.defer=true;a.src='/_vercel/insights/script.js';document.head.appendChild(a)}})();`;

/** Billing lengths and the per-day line (src/config/pricing.json, as the app reads it). */
const PRICING = JSON.parse(readFileSync(join(here, '..', '..', 'src', 'config', 'pricing.json'), 'utf8'));

/** "Under USD 0.50 a day" while the monthly price is under it, otherwise the monthly price ÷ 30 (src/config/pricing.ts). */
const perDayUnder = (minor, currency) => {
  const under = PRICING.perDayUnder[currency];
  return under !== undefined && minor <= under * 30 ? under : Math.ceil(minor / 30);
};

/** The website's one currency: USD for every visitor (global pricing brief of 12 Dec 2026, A1.3). */
export const SITE_CURRENCY = 'USD';

/**
 * The prices the page shows, in USD, from the price list (price_list(), Part 2.1; null without it: the price parts are
 * left out): per branch for up to `included_people`, each extra login, every billing length with what it saves, the
 * per-day line (full update brief, Phase 2).
 */
export function priceSet(row) {
  if (!row || !Array.isArray(row.prices)) return null;
  const people = Number(row.included_people);
  const at = (currency, months) => row.prices.find((p) => p.currency === currency && Number(p.months) === months);
  const set = (currency) => {
    const month = at(currency, 1);
    if (!month || PRICING.lengths.some((l) => !at(currency, l.months))) return null;
    const base = Number(month.branch_minor);
    const extra = Number(month.login_minor);
    return {
      currency,
      baseMinor: base,
      extraMinor: extra,
      price: money(base, currency),
      extra: money(extra, currency),
      perDay: money(perDayUnder(base, currency), currency),
      lengths: PRICING.lengths.map((l) => {
        const p = at(currency, l.months);
        const total = Number(p.branch_minor);
        return { ...l, ...lengthOffer(base, l.months, total), branchMinor: total, loginMinor: Number(p.login_minor), total: money(total, currency), extraTotal: money(Number(p.login_minor), currency) };
      }),
    };
  };
  const usd = set(SITE_CURRENCY);
  return usd ? { people, ...usd } : null;
}

export function renderPage({ root, lang, row, pilot, contact, company, api, brand, site, supabase, year, lowerPage = false, topic = null }) {
  const t = translator(root, lang);
  const rtl = LANGUAGES.find((l) => l.code === lang).rtl;
  // WhatsApp (owner's fix list A4): the number and message from Console → Settings → Contact as the build read them;
  // the page script reads them again when the page opens, so a change shows without a new build.
  const digits = (contact?.whatsapp_number ?? '').replace(/\D/g, '');
  const hasPilot = Boolean(pilot && Number(pilot.max) > 0);
  const c = {
    t,
    lang,
    rtl,
    brand,
    site,
    year,
    // The company from Console → Settings → Company as the build read it (Part 1.2); null until it can be read.
    company: company ?? null,
    prices: priceSet(row),
    // Starter, Advanced and Team, once they are on sale; null keeps the one price.
    plans: planSet(row),
    lowerPage,
    topic,
    // A new salon's free days ("Free days for a new salon"); null when the settings could not be read.
    freeDays: row?.public_free_days == null ? null : Number(row.public_free_days),
    // The pilot (full update, Phase 6): its days as months, its size and the places left; null hides it.
    pilot:
      hasPilot
        ? { days: Number(pilot.days), months: Math.max(1, Math.round(Number(pilot.days) / 30)), max: Number(pilot.max), placesLeft: Number(pilot.places_left) }
        : null,
    startLabel: t('auth.landing.tryFree'),
    hasWhatsApp: digits.length >= 8,
    // The same number for the structured data (Organization, website fixes of 12 Dec 2026, C1).
    whatsappDigits: digits,
    waMessage: contact?.whatsapp_message ?? '',
    wa: (text) => `https://wa.me/${digits}?text=${encodeURIComponent(text)}`,
    madeIn: site.madeIn === 'Dubai, UAE' ? t('auth.landing.place.dubai') : site.madeIn,
    icon: (name, options) => icon(root, name, options),
  };
  // For the page script: the calculator's prices and words (RTL values isolated as the translator does).
  const own = JSON.parse(readFileSync(join(root, 'src', 'locales', `${lang}.json`), 'utf8'));
  const mine = (key) => key.split('.').reduce((n, k) => n?.[k], own);
  const raw = (key) => mine(key) ?? t(key);
  const sq = {
    lang,
    rtl,
    people: row?.included_people ?? 4,
    // The price per branch and per extra login for every length (the calculator adds them up).
    set: c.prices
      ? { currency: c.prices.currency, lengths: Object.fromEntries(c.prices.lengths.map((l) => [l.months, { branch: l.branchMinor, login: l.loginMinor }])) }
      : null,
    plans: planScript(c, raw),
    lengths: PRICING.lengths,
    texts: { total: raw('auth.landing.calc.total'), perBranch: raw('auth.landing.calc.perBranch') },
    // The database (its public key, as the app's own page has it): the WhatsApp setting is read again from it.
    api: api?.url && api?.key ? { url: api.url, key: api.key } : null,
    // The company line's words, filled in again when the page opens (Part 1.2).
    company: { app: brand.appName, year, productOf: raw('auth.landing.footer.productOf'), productOfNoZone: raw('auth.landing.footer.productOfNoZone'), contact: raw('auth.landing.contact') },
    // The pilot form posts to the database (the public key, as the app's own page has it); the places are refreshed.
    pilot: c.pilot && api?.url && api?.key
      ? {
          texts: {
            thanks: raw('auth.landing.pilot.form.thanks'),
            error: raw('auth.landing.pilot.form.error'),
            tooMany: raw('auth.landing.pilot.form.tooMany'),
            invalid: {
              name: raw('auth.landing.pilot.form.invalid.name'),
              salon_name: raw('auth.landing.pilot.form.invalid.salon'),
              staff_count: raw('auth.landing.pilot.form.invalid.staff'),
              whatsapp: raw('auth.landing.pilot.form.invalid.whatsapp'),
              whatsapp_ok: raw('auth.landing.pilot.form.invalid.ok'),
            },
            // The plural forms the page's language writes (Arabic: six), picked in the browser by Intl.PluralRules;
            // a form it leaves out (Spanish "many", for millions) uses "other".
            places: Object.fromEntries(
              ['zero', 'one', 'two', 'few', 'many', 'other']
                .filter((form) => form === 'other' || mine(`auth.landing.pilot.places_${form}`))
                .map((form) => [form, raw(`auth.landing.pilot.places_${form}`)]),
            ),
          },
        }
      : null,
  };
  // The pilot is the main offer in the UAE (owner's fix list round 2, B1): right after the hero, for visitors in the UAE
  // only (its section is `.uae`, by country); everyone else gets the page without it.
  const main = [pilotSection(c), keep(c), owners(c), proof(c), features(c), video(c), types(c), steps(c), pricing(c), compare(c), trust(c), faq(c), finalCall(c)].join('\n');
  // A page about one kind of salon (topics.mjs), in English for everyone: no change to the visitor's language.
  if (topic) {
    return onTopicPage(`<!doctype html>
<html lang="en" dir="ltr"${c.hasWhatsApp ? ' data-wa' : ''}>
${head(c, CSS, early(lang, true, true))}
<body>
${siteHeader(c)}
${topicMain(c, topic)}
${footer(c)}
${floating(c)}
<script>window.SQ=${JSON.stringify({ ...sq, pilot: null }).replace(/</g, '\\u003c')}</script>
<script>${CLIENT}</script>
</body>
</html>
`);
  }
  if (lowerPage) {
    return onLowerPage(
      `<!doctype html>
<html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}" data-lower="1" data-lower-page${c.hasWhatsApp ? ' data-wa' : ''}>
${head(c, CSS, early(lang, true))}
<body>
${siteHeader(c)}
<main>
${lowerPrices(c)}
</main>
${footer(c)}
${floating(c)}
<script>window.SQ=${JSON.stringify({ ...sq, pilot: null }).replace(/</g, '\\u003c')}</script>
<script>${CLIENT}</script>
</body>
</html>
`,
      lang,
    );
  }
  return `<!doctype html>
<html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"${c.hasWhatsApp ? ' data-wa' : ''}>
${head(c, CSS, early(lang))}
<body>
${pilotBar(c)}
${siteHeader(c)}
${hero(c)}
${factsStrip(c)}
<main>
${main}
</main>
${footer(c)}
${floating(c)}
${tour(c, button)}
<script>window.SQ=${JSON.stringify(sq).replace(/</g, '\\u003c')}</script>
<script>${CLIENT}</script>
</body>
</html>
`;
}
