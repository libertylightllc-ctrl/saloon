/**
 * The website home page, top half, as plain HTML (website brief 4.1): the same sections, words and pictures as the
 * app's home page (src/features/landing), laid out by site.css. `c` is the page context from page.mjs.
 */
import { phone, shot } from './shots.mjs';
import { esc, LANGUAGES, pathOf } from './text.mjs';

/** `load`: true = when scrolled near (below the first screen), false = at once, 'first' = at once and before the rest
 *  (the largest picture on the first screen). */
const img = (name, w, h, alt = '', load = true) =>
  `<img src="/site/img/${name}" width="${w}" height="${h}" alt="${esc(alt)}"${load === true ? ' loading="lazy" decoding="async"' : load === 'first' ? ' fetchpriority="high"' : ''}>`;

/** The hero's phones change size with the page width (site.css .visual). */
export const HERO_SIZES = '(min-width: 980px) 270px, (min-width: 640px) 233px, 173px';

/** The page's buttons (parts.tsx BrandButton): always real links. */
/**
 * A WhatsApp link's address and markers (owner's fix list A4). Every WhatsApp link is in the page, with class `wa-on`:
 * shown while a number is set (`html[data-wa]`, site.css) and pointed at it again when the page opens (client.js), so
 * a number saved in Console → Settings shows without a new build. `text`: a message of its own (Book a demo).
 */
export const DEMO_TEXT = "Hi, I'd like a quick demo of Saloqo for my salon.";
export const waHref = (c, text) => ` href="${esc(c.wa(text ?? c.waMessage))}" data-wa-link${text ? ` data-wa-text="${esc(text)}"` : ''}`;

export const button = (c, { label, href, kind = 'teal', icon, attrs = '', cls = '' }) =>
  `<a class="btn btn-${kind} ${cls}" href="${esc(href)}"${attrs}><span>${esc(label)}</span>${icon ? c.icon(icon, { size: 18, flip: icon === 'chevronRight' }) : ''}</a>`;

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

/**
 * The strip under the hero (global pricing brief of 12 Dec 2026, A4.4): four equal items, each two to five words with
 * the same icon size. "7 languages" is a fixed label; hovering or tapping it shows the list (client.js keeps
 * `aria-expanded` for taps; the list is also in the label for screen readers).
 */
function facts(c) {
  const list = LANGUAGES.map((l) => `<li lang="${l.code}">${esc(l.name)}</li>`).join('');
  const names = LANGUAGES.map((l) => l.name).join(', ');
  const languages = `<button type="button" class="fact-pop" aria-expanded="false" aria-controls="fact-langs">${c.icon('globe', { size: 20 })}<span>${esc(c.t('auth.landing.facts.languages'))}</span><span class="sr">: ${esc(names)}</span></button><ul class="pop" id="fact-langs" aria-hidden="true">${list}</ul>`;
  const item = (icon, key) => `${c.icon(icon, { size: 20 })}<span>${esc(c.t(`auth.landing.facts.${key}`))}</span>`;
  const items = [
    ['booking', item('calendar', 'booking')],
    ['languages', languages],
    ['devices', item('smartphone', 'devices')],
    ['private', item('shield', 'private')],
  ];
  return `<ul class="facts">${items.map(([k, html]) => `<li class="fact-${k}">${html}</li>`).join('')}</ul>`;
}

/** The three promises under the buttons, one row, each with a check (A4.3). */
function checks(c) {
  const items = ['card', 'setup', 'export'].map((k) => `<li>${c.icon('check', { size: 14, stroke: 2.6 })}<span>${esc(c.t(`auth.landing.checks.${k}`))}</span></li>`).join('');
  return `<ul class="checks">${items}</ul>`;
}

/** The menu links (desktop: in the header; phones and tablets: in the menu). */
const navLinks = (c) =>
  [
    ['#features', 'auth.landing.nav.features'],
    ['#pricing', 'auth.landing.nav.pricing'],
    // Visitors in the UAE only (by country), while there is a pilot (full update, Phases 3 and 6).
    ...(c.pilot ? [['#pilot', 'auth.landing.nav.pilot', 'uae']] : []),
    ['#faq', 'auth.landing.nav.faq'],
  ]
    .map(([href, key, cls]) => `<a href="${href}"${cls ? ` class="${cls}"` : ''}>${esc(c.t(key))}</a>`)
    .join('');

/**
 * The sticky header (full update brief, Phase 3): logo · Features · Pricing · FAQ · language · Sign in · "Try it free"
 * on a computer; on a phone the logo, "Try it free" (always on screen) and a menu with the rest.
 */
export function siteHeader(c) {
  const t = c.t;
  const wa = `<a class="wa-link not-phone wa-on"${waHref(c)}${external} data-event="cta_whatsapp" aria-label="${esc(t('auth.landing.whatsapp'))}">${c.icon('messageCircle', { size: 18 })}</a>`;
  const langs = LANGUAGES.map(
    (l) => `<a href="${pathOf(l.code)}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}"${l.code === c.lang ? ' aria-current="page"' : ''}>${esc(l.name)}</a>`,
  ).join('');
  return `<header class="site-header navy" id="top">
<div class="inner header-inner">
<a class="brand" href="${pathOf(c.lang)}">${img('mark-72.webp', 36, 36, '', false)}<span>${esc(c.brand.appName)}</span></a>
<nav class="main-nav wide-only" aria-label="${esc(t('auth.landing.nav.menu'))}">${navLinks(c)}</nav>
<div class="header-actions">${wa}<span class="not-phone">${languageMenu(c)}</span><a class="signin not-phone" href="/sign-in" data-keep-lang>${esc(t('auth.landing.signIn'))}</a>${button(c, { label: t('auth.landing.tryFree'), href: '#types', attrs: ' data-start="header"', cls: 'btn-sm' })}
<details class="menu narrow-only"><summary aria-label="${esc(t('auth.landing.nav.menu'))}">${c.icon('menu', { size: 22 })}</summary>
<nav class="menu-panel">${navLinks(c)}<a href="/sign-in" data-keep-lang>${esc(t('auth.landing.signIn'))}</a><a class="wa-on"${waHref(c)}${external} data-event="cta_whatsapp">${esc(t('auth.landing.whatsapp'))}</a><div class="menu-langs">${c.icon('languages', { size: 16 })}${langs}</div></nav></details>
</div>
</div>
</header>`;
}

export function hero(c) {
  const t = c.t;
  const ask = `<a class="ask wa-on"${waHref(c)}${external} data-event="cta_whatsapp">${c.icon('messageCircle', { size: 16 })}<span>${esc(t('auth.landing.askWhatsApp'))}</span></a>`;
  // "Book a demo": the owner's calendar link, else WhatsApp with a ready message (hidden without a number).
  const demo = c.site.demoBookingUrl
    ? button(c, { label: t('auth.landing.demo'), href: c.site.demoBookingUrl, kind: 'outline', attrs: `${external} data-event="cta_book_demo"`, cls: 'not-phone' })
    : button(c, { label: t('auth.landing.demo'), href: c.wa(DEMO_TEXT), kind: 'outline', attrs: `${external} data-wa-link data-wa-text="${esc(DEMO_TEXT)}" data-event="cta_book_demo"`, cls: 'not-phone wa-on' });
  return `<section class="hero navy" aria-labelledby="hero-title">
<div class="backdrop glow-hero"></div>
<div class="inner hero-inner">
<div class="hero-body">
<div class="copy">
<p class="eyebrow on-navy not-phone">${c.icon('sparkles', { size: 14 })}<span>${esc(t('auth.landing.eyebrow'))}</span></p>
<h1 class="t-hero" id="hero-title">${esc(t('auth.landing.headline'))}</h1>
<p class="t-lead muted">${esc(t('auth.landing.lead'))}</p>
<div class="ctas" id="hero-cta">${button(c, { label: c.startLabel, href: '#types', icon: 'chevronRight', attrs: ' data-start="hero"' })}${button(c, { label: t('auth.landing.seeHow'), href: c.site.demoVideoUrl ? '#video' : '#features', kind: 'outline', attrs: ' data-tour' })}${demo}</div>
${ask}
${checks(c)}
</div>
<div class="hero-visual"><div class="visual">
${img('star-300.webp', 300, 300, '', false).replace('<img', '<img class="star"')}
${phone(c, 'gents-queue', 232, 7, false, 'p-back', HERO_SIZES)}
${phone(c, 'ladies-home', 270, -5, 'first', 'p-front', HERO_SIZES)}
${shot(c, 'queue-card', { load: false, w: 640, h: 355, cls: 'qcard' })}
<p class="chip">${c.icon('check', { size: 16, stroke: 2.6 })}<span>${esc(t('auth.landing.balanced'))}</span></p>
</div></div>
${facts(c)}
</div>
</div>
</section>`;
}

export function keep(c) {
  return `<section class="band lilac keep" aria-labelledby="keep-title"><div class="inner"><div class="keep-row">
<span class="round-icon">${c.icon('repeat', { size: 22 })}</span>
<div><h2 class="t-h4" id="keep-title">${esc(c.t('auth.landing.keep.title'))}</h2><p class="muted">${esc(c.t('auth.landing.keep.body'))}</p></div>
</div></div></section>`;
}

const tick = (c, size = 28) => `<span class="tick" style="--s:${size}px">${c.icon('check', { size: Math.round(size * 0.6), stroke: 2.6 })}</span>`;

/** "Made for salon owners"; not on a phone (owner's fix list round 2, Part B: a shorter page), where the features say
 *  the same. */
export function owners(c) {
  const items = ['live', 'closing', 'pay', 'reminders', 'stock', 'reports'];
  return `<section class="band mist owners not-phone"><div class="inner owners-row">
<div class="owners-visual wide-only"><span class="halo"></span>${phone(c, 'gents-reports', 290, -4)}</div>
<div class="copy">
<p class="eyebrow not-phone">${c.icon('sparkles', { size: 14 })}<span>${esc(c.t('auth.landing.owners.eyebrow'))}</span></p>
<h2 class="t-section">${esc(c.t('auth.landing.owners.title'))}</h2>
<p class="t-lead muted">${esc(c.t('auth.landing.owners.lead'))}</p>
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
  return `<section class="band card proof"><div class="inner stack">${statsHtml}${quotes ? `<div class="quotes">${quotes}</div>` : ''}</div></section>`;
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
  ['booking', 'calendarPlus', 'gents-booking', true],
  ['queue', 'users', 'gents-queue', false],
  ['sale', 'receipt', 'gents-sale', false],
];
export const dots = (n) => `<div class="dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>`;

export function features(c) {
  const t = c.t;
  // One text for every visitor (global pricing brief, A1.8): the WPS and tax lines name the UAE as one example.
  const body = (k) => esc(t(`auth.landing.features.${k}.body`));
  const big = BIG.map(
    ([k, i, name, dark]) => `<article class="big${dark ? ' navy' : ''}">${dark ? '<div class="backdrop glow-tile"></div>' : ''}
<div class="big-copy"><span class="ring${dark ? ' ring-dark' : ''}">${c.icon(i, { size: 20 })}</span><h3 class="t-h2">${esc(t(`auth.landing.features.${k}.title`))}</h3><p>${body(k)}</p></div>
<div class="big-shot">${phone(c, name, 230, dark ? 4 : -4)}</div></article>`,
  ).join('');
  const small = SMALL.map(
    ([k, i]) => `<article class="small"><span class="ring">${c.icon(i, { size: 20 })}</span><h3 class="t-h4">${esc(t(`auth.landing.features.${k}.title`))}</h3><p class="muted">${body(k)}</p></article>`,
  ).join('');
  return `<section class="band card features" id="features"><div class="inner stack-lg">
<div class="head"><h2 class="t-section center">${esc(t('auth.landing.featuresTitle'))}</h2><p class="t-lead muted center not-phone">${esc(t('auth.landing.featuresLead'))}</p></div>
<div class="swipe-wrap"><div class="bigs swipe" data-swipe>${big}</div>${dots(BIG.length)}</div>
<div class="swipe-wrap"><div class="smalls swipe" data-swipe>${small}</div>${dots(SMALL.length)}</div>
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
  return `<section class="band navy video" id="video"><div class="backdrop glow-center"></div><div class="inner stack center-items">
<h2 class="t-section center">${esc(c.t('auth.landing.video.title'))}</h2>
<div class="video-box"><button type="button" class="poster" data-video="${esc(src)}" data-kind="${yt || vimeo ? 'frame' : 'file'}" data-title="${esc(c.t('auth.landing.video.title'))}" aria-label="${esc(c.t('auth.landing.video.play'))}">${poster}<span class="play">${c.icon('play', { size: 30 })}</span></button></div>
</div></section>`;
}
