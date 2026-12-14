/**
 * The website home page, top half, as plain HTML (website brief 4.1), in the "Midnight & Mint" look (premium redesign
 * brief of 12 Dec 2026): the same words as before, laid out by site.css. `c` is the page context from page.mjs.
 */
import { existsSync, readFileSync } from 'node:fs';

import { phone, shot } from './shots.mjs';
import { esc, LANGUAGES, pathOf } from './text.mjs';

/** `load`: true = when scrolled near (below the first screen), false = at once, 'first' = at once and before the rest
 *  (the largest picture on the first screen). */
const img = (name, w, h, alt = '', load = true) =>
  `<img src="/site/img/${name}" width="${w}" height="${h}" alt="${esc(alt)}"${load === true ? ' loading="lazy" decoding="async"' : load === 'first' ? ' fetchpriority="high"' : ''}>`;

/**
 * A picture from the logo kit (brand-kit/, made web-sized in assets/site/brand/ by scripts/site/brand.py), `height`
 * px tall, its width from the PNG itself; null until the kit is there.
 */
export function logo(name, height, alt, attrs = '') {
  const file = new URL(`../../assets/site/brand/${name}.png`, import.meta.url);
  if (!existsSync(file)) return null;
  const png = readFileSync(file);
  const width = Math.round((png.readUInt32BE(16) / png.readUInt32BE(20)) * height);
  return `<img src="/site/brand/${name}.png" width="${width}" height="${height}" alt="${esc(alt)}"${attrs}>`;
}

/** The hero's phone: 210 px wide on a phone, 180 px beside the laptop from a tablet up (site.css .stage). */
export const HERO_SIZES = '(min-width: 640px) 180px, 210px';

/**
 * A WhatsApp link's address and markers (owner's fix list A4). Every WhatsApp link is in the page, with class `wa-on`:
 * shown while a number is set (`html[data-wa]`, site.css) and pointed at it again when the page opens (client.js), so
 * a number saved in Console → Settings shows without a new build. `text`: a message of its own (Book a demo).
 */
export const DEMO_TEXT = "Hi, I'd like a quick demo of Saloqo for my salon.";
export const waHref = (c, text) => ` href="${esc(c.wa(text ?? c.waMessage))}" data-wa-link${text ? ` data-wa-text="${esc(text)}"` : ''}`;

/**
 * The page's buttons: always real links. `kind`: teal (mint, the main one), outline (on navy) or line (on white).
 * `short`: a shorter label for phones, when the language has one (French header: "Essai gratuit", Arafath 15 Dec 2026).
 */
const labelHtml = (label, short) =>
  short && short !== label ? `<span class="not-phone">${esc(label)}</span><span class="phone-only">${esc(short)}</span>` : esc(label);
export const button = (c, { label, short, href, kind = 'teal', icon, attrs = '', cls = '' }) =>
  `<a class="btn btn-${kind} ${cls}" href="${esc(href)}"${attrs}><span>${labelHtml(label, short)}</span>${icon ? c.icon(icon, { size: 18, flip: icon === 'chevronRight' }) : ''}</a>`;

/**
 * "See everything included", "Compare all", "More questions" (owner's fix list round 2, B2–B4): on a phone, the parts
 * marked `more-extra` inside the `data-more` box wait behind this button (site.css, client.js); wider screens and a
 * page without its script show everything, and search engines read it all.
 */
export const moreButton = (c, key) =>
  `<button type="button" class="more-btn" aria-expanded="false" data-more-btn="${key}" data-less="${esc(c.t('auth.landing.more.less'))}">${esc(c.t(`auth.landing.more.${key}`))}</button>`;

const external = ' target="_blank" rel="noopener noreferrer"';

function languageMenu(c) {
  const current = LANGUAGES.find((l) => l.code === c.lang);
  const links = LANGUAGES.map(
    (l) =>
      `<li><a href="${pathOf(l.code)}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}"${l.code === c.lang ? ' aria-current="page"' : ''}>${esc(l.name)}</a></li>`,
  ).join('');
  return `<details class="lang"><summary aria-label="${esc(`${c.t('language.title')}: ${current.name}`)}">${c.icon('languages', { size: 16 })}<span>${c.lang.toUpperCase()}</span></summary><ul>${links}</ul></details>`;
}

/** "Made in Dubai", in the page's language (the hero's label). */
const madeInDubai = (c) => c.t('auth.landing.footer.madeIn', { place: c.t('auth.landing.place.dubai') });

/**
 * The strip under the hero (premium redesign, Part 3.4): "Built in Dubai", "7 languages", the free booking page with
 * no commission, private data, each with a teal line icon. "7 languages" shows the list on hover or tap (client.js
 * keeps `aria-expanded` for taps; the list is also in the label for screen readers).
 */
export function factsStrip(c) {
  const list = LANGUAGES.map((l) => `<li lang="${l.code}">${esc(l.name)}</li>`).join('');
  const names = LANGUAGES.map((l) => l.name).join(', ');
  const languages = `<button type="button" class="fact-pop" aria-expanded="false" aria-controls="fact-langs">${c.icon('globe', { size: 20 })}<span>${esc(c.t('auth.landing.facts.languages'))}</span><span class="sr">: ${esc(names)}</span></button><ul class="pop" id="fact-langs" aria-hidden="true">${list}</ul>`;
  const item = (icon, key) => `${c.icon(icon, { size: 20 })}<span>${esc(c.t(`auth.landing.facts.${key}`))}</span>`;
  const items = [
    ['built', item('mapPin', 'builtIn')],
    ['languages', languages],
    ['booking', item('calendar', 'booking')],
    ['private', item('shield', 'private')],
  ];
  return `<div class="band card facts-band"><div class="inner"><ul class="facts">${items.map(([k, html]) => `<li class="fact-${k}">${html}</li>`).join('')}</ul></div></div>`;
}

/** The small print under the hero's buttons, one line with dots between (A4.3). */
function checks(c) {
  const items = ['card', 'setup', 'export'].map((k) => `<li>${esc(c.t(`auth.landing.checks.${k}`))}</li>`).join('');
  return `<ul class="checks">${items}</ul>`;
}

/** The menu links (desktop: in the header; phones and tablets: in the menu): Features, Pricing, Contact, and the
 *  pilot for visitors in the UAE while there is one. */
const navLinks = (c) =>
  [
    ['#features', 'auth.landing.nav.features'],
    ['#pricing', 'auth.landing.nav.pricing'],
    ...(c.pilot ? [['#pilot', 'auth.landing.nav.pilot', 'uae']] : []),
    ['/contact', 'legal.contact.title', '', ' data-keep-lang'],
  ]
    .map(([href, key, cls, attrs = '']) => `<a href="${href}"${cls ? ` class="${cls}"` : ''}${attrs}>${esc(c.t(key))}</a>`)
    .join('');

/**
 * The sticky header on navy (premium redesign, Part 3.1): the light logo · Features · Pricing · Contact · language ·
 * Sign in · "Try it free" on a computer; on a phone the logo, the menu and "Try it free".
 */
export function siteHeader(c) {
  const t = c.t;
  const langs = LANGUAGES.map(
    (l) => `<a href="${pathOf(l.code)}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}"${l.code === c.lang ? ' aria-current="page"' : ''}>${esc(l.name)}</a>`,
  ).join('');
  const brand = logo('logo-light', 40, c.brand.appName, ' fetchpriority="high"') ?? `${img('mark-72.webp', 36, 36, '', false)}<span class="brand-name">${esc(c.brand.appName)}</span>`;
  return `<header class="site-header navy" id="top">
<div class="inner header-inner">
<a class="brand" href="${pathOf(c.lang)}">${brand}</a>
<nav class="main-nav wide-only" aria-label="${esc(t('auth.landing.nav.menu'))}">${navLinks(c)}</nav>
<div class="header-actions"><span class="not-phone">${languageMenu(c)}</span><a class="signin not-phone" href="/sign-in" data-keep-lang>${esc(t('auth.landing.signIn'))}</a>${button(c, { label: t('auth.landing.tryFree'), short: t('auth.landing.tryFreeShort'), href: '#types', attrs: ' data-start="header"', cls: 'btn-sm' })}
<details class="menu narrow-only"><summary aria-label="${esc(t('auth.landing.nav.menu'))}">${c.icon('menu', { size: 22 })}</summary>
<nav class="menu-panel">${navLinks(c)}<a href="/sign-in" data-keep-lang>${esc(t('auth.landing.signIn'))}</a><a class="wa-on"${waHref(c)}${external} data-event="cta_whatsapp">${esc(t('auth.landing.whatsapp'))}</a><div class="menu-langs">${c.icon('languages', { size: 16 })}${langs}</div></nav></details>
</div>
</div>
</header>`;
}

/**
 * The hero on navy (Part 3.3): a mint label, the headline, the subline, "Try it free" and "Book a demo" (WhatsApp),
 * the small print, "See how it works", and the app in a laptop with a phone over it (the phone alone on a phone).
 */
export function hero(c) {
  const t = c.t;
  // "Book a demo": the owner's calendar link, else WhatsApp with a ready message (hidden without a number).
  const demo = c.site.demoBookingUrl
    ? button(c, { label: t('auth.landing.demo'), href: c.site.demoBookingUrl, kind: 'outline', attrs: `${external} data-event="cta_book_demo"` })
    : button(c, { label: t('auth.landing.demo'), href: c.wa(DEMO_TEXT), kind: 'outline', attrs: `${external} data-wa-link data-wa-text="${esc(DEMO_TEXT)}" data-event="cta_book_demo"`, cls: 'wa-on' });
  const how = `<a class="how" href="${c.site.demoVideoUrl ? '#video' : '#features'}" data-tour>${c.icon('play', { size: 16 })}<span>${esc(t('auth.landing.seeHow'))}</span></a>`;
  const laptop = ['gents-queue', 'gents-sale', 'gents-reports'].map((name) => shot(c, name, { sizes: '180px' })).join('');
  return `<section class="hero navy" aria-labelledby="hero-title">
<div class="inner hero-inner">
<div class="hero-body">
<div class="copy">
<p class="label">${esc(t('auth.landing.salonSoftware'))} · ${esc(madeInDubai(c))}</p>
<h1 class="t-hero" id="hero-title">${esc(t('auth.landing.headline'))}</h1>
<p class="t-lead">${esc(t('auth.landing.lead'))}</p>
<div class="ctas" id="hero-cta">${button(c, { label: c.startLabel, href: '#types', attrs: ' data-start="hero"' })}${demo}</div>
${checks(c)}
${how}
</div>
<div class="stage" data-testid="hero-visual">
<div class="laptop" aria-hidden="true"><div class="laptop-screen"><div class="laptop-view">${laptop}</div></div><div class="laptop-base"></div></div>
${phone(c, 'ladies-home', 230, 0, 'first', '', HERO_SIZES)}
</div>
</div>
</div>
</section>`;
}

export function keep(c) {
  return `<section class="band alt keep" aria-labelledby="keep-title"><div class="inner"><div class="keep-row">
<span class="round-icon">${c.icon('repeat', { size: 22 })}</span>
<div><h2 class="t-h4" id="keep-title">${esc(c.t('auth.landing.keep.title'))}</h2><p class="muted">${esc(c.t('auth.landing.keep.body'))}</p></div>
</div></div></section>`;
}

const tick = (c, size = 28) => `<span class="tick" style="--s:${size}px">${c.icon('check', { size: Math.round(size * 0.6), stroke: 2.4 })}</span>`;

/** "Made for salon owners"; not on a phone (owner's fix list round 2, Part B: a shorter page), where the features say
 *  the same. */
export function owners(c) {
  const items = ['live', 'closing', 'pay', 'reminders', 'stock', 'reports'];
  return `<section class="band card section owners not-phone"><div class="inner owners-row">
<div class="owners-visual wide-only"><span class="halo"></span>${phone(c, 'gents-reports', 290, -4)}</div>
<div class="copy">
<p class="label">${esc(c.t('auth.landing.owners.eyebrow'))}</p>
<h2 class="t-section">${esc(c.t('auth.landing.owners.title'))}</h2>
<p class="t-lead">${esc(c.t('auth.landing.owners.lead'))}</p>
<ul class="ticks">${items.map((k) => `<li>${tick(c)}<span>${esc(c.t(`auth.landing.owners.items.${k}`))}</span></li>`).join('')}</ul>
</div></div></section>`;
}

export function proof(c) {
  // Real customers and numbers only (owner's config); no company name (Saloqo is not yet a registered company).
  const { stats, testimonials } = c.site;
  if (!testimonials.length && !stats.length) return '';
  const statsHtml = stats.length ? `<ul class="stats">${stats.map((s) => `<li><strong class="t-section">${esc(s.value)}</strong><span class="muted">${esc(s.label)}</span></li>`).join('')}</ul>` : '';
  const quotes = testimonials
    .map(
      (q) => `<figure class="quote"><blockquote class="t-lead">“${esc(q.quote)}”</blockquote><figcaption>${q.photoUrl ? `<img src="${esc(q.photoUrl)}" width="44" height="44" alt="" loading="lazy">` : ''}<span><strong>${esc(q.name)}</strong><span class="t-small muted">${esc([q.role, q.salon, q.city].filter(Boolean).join(' · '))}</span></span></figcaption></figure>`,
    )
    .join('');
  return `<section class="band alt section proof"><div class="inner stack">${statsHtml}${quotes ? `<div class="quotes">${quotes}</div>` : ''}</div></section>`;
}

const SMALL = [
  ['closing', 'banknote'],
  ['staff', 'clock'],
  ['compliance', 'shield'],
  ['stock', 'boxes'],
  ['reports', 'chart'],
  ['roles', 'userCheck'],
];
const BIG = [
  ['booking', 'calendarPlus', 'gents-booking'],
  ['queue', 'users', 'gents-queue'],
  ['sale', 'receipt', 'gents-sale'],
];

/** Features (Part 3.5): every card white with a hairline, one teal line icon and a navy title; on a phone one under
 *  the other (Arafath, 14 Dec 2026: no sideways rows). */
export function features(c) {
  const t = c.t;
  // One text for every visitor (global pricing brief, A1.8): the WPS and tax lines name the UAE as one example.
  const body = (k) => esc(t(`auth.landing.features.${k}.body`));
  const big = BIG.map(
    ([k, i, name], n) => `<article class="big box">
<div class="big-copy"><span class="ico">${c.icon(i, { size: 26 })}</span><h3 class="t-h2">${esc(t(`auth.landing.features.${k}.title`))}</h3><p>${body(k)}</p></div>
<div class="big-shot">${phone(c, name, 230, n % 2 ? 4 : -4)}</div></article>`,
  ).join('');
  const small = SMALL.map(
    ([k, i]) => `<article class="small box"><span class="ico">${c.icon(i, { size: 26 })}</span><h3 class="t-h4">${esc(t(`auth.landing.features.${k}.title`))}</h3><p>${body(k)}</p></article>`,
  ).join('');
  return `<section class="band card section rule-top features" id="features"><div class="inner stack-lg">
<div class="head"><h2 class="t-section center">${esc(t('auth.landing.featuresTitle'))}</h2><p class="t-lead center not-phone">${esc(t('auth.landing.featuresLead'))}</p></div>
<div class="bigs">${big}</div>
<div class="smalls">${small}</div>
</div></section>`;
}

/** A 60–90 second walkthrough (brief 2.9), only with `site.demoVideoUrl`; the player loads on play. */
export function video(c) {
  const url = c.site.demoVideoUrl;
  if (!url) return '';
  const yt = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/.exec(url);
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(url);
  const src = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` : vimeo ? `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1` : url;
  const poster = yt ? `<img src="https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg" width="480" height="360" alt="" loading="lazy">` : '';
  return `<section class="band alt section video" id="video"><div class="inner stack center-items">
<h2 class="t-section center">${esc(c.t('auth.landing.video.title'))}</h2>
<div class="video-box"><button type="button" class="poster" data-video="${esc(src)}" data-kind="${yt || vimeo ? 'frame' : 'file'}" data-title="${esc(c.t('auth.landing.video.title'))}" aria-label="${esc(c.t('auth.landing.video.play'))}">${poster}<span class="play">${c.icon('play', { size: 30 })}</span></button></div>
</div></section>`;
}
