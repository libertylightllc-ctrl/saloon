/**
 * The website's pages about one kind of salon (owner, 29 Dec 2026): the words are in topicTexts.mjs, the pictures are
 * the app's own (assets/site/shots/en/usd). Same header, footer and colours as the home page. English only until the
 * words are approved, so the language links lead to the home page in that language.
 */
import { existsSync, readFileSync } from 'node:fs';

import { planFigures, planMonths } from './plans.mjs';
import { shotUrl } from './shots.mjs';
import { button, DEMO_TEXT, waHref } from './sections-top.mjs';
import { esc } from './text.mjs';
import { TOPICS } from './topicTexts.mjs';

export { TOPICS };
export const topicPath = (topic) => `/${topic.path}`;

/** Dirhams for a dollar: the fixed rate the database counts with too (src/config/fixedRates.test.ts holds them together). */
const RATES = JSON.parse(readFileSync(new URL('../../src/config/fixedRates.json', import.meta.url), 'utf8'));
/** "about AED 37 a month", in whole dirhams, for a page about a country whose money has a fixed rate. */
const about = (topic, minor) => (topic.currency ? `<p class="about">about ${topic.currency}\u00a0${Math.round((minor * RATES[topic.currency]) / 100)} a month</p>` : '');

const SHOTS = new URL('../../assets/site/shots/en/usd/', import.meta.url);
const external = ' target="_blank" rel="noopener noreferrer"';

/** The app's own screen in a phone frame; nothing (and a warning) while the picture has not been taken. */
function picture([name, alt], first = false) {
  if (!existsSync(new URL(`${name}-360.webp`, SHOTS))) {
    console.warn(`Website: no picture ${name} yet.`);
    return '';
  }
  const how = first ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"';
  const small = shotUrl('en', `${name}-360.webp`);
  const src = shotUrl('en', `${name}.webp`);
  return `<div class="phone" style="--tilt:0deg"><img src="${src}" srcset="${small} 360w, ${src} 600w" sizes="(min-width: 900px) 350px, 280px" width="600" height="1298" alt="${esc(alt)}"${how}></div>`;
}

/** "Try It Free": the sign-up with this page's salon type picked, or the types on the home page. */
const start = (c, topic, position, more = {}) =>
  button(c, { label: c.startLabel, href: topic.type ? '/sign-up' : '/#types', attrs: `${topic.type ? ` data-type="${topic.type}"` : ''} data-start="${position}"`, ...more });

const plus = '<span class="plus-tag">In Advanced And Team</span>';

/**
 * The price part (owner, 30 Dec 2026): the real prices of the price list, for the visitor's country as on the home page
 * (plans.mjs: the standard list, or the lower one in the countries that have it). Without a price list it is left out.
 */
function priceBand(c, topic) {
  const { people, countries } = c.plans;
  const tiles = (cls, set) => {
    const f = planFigures(set);
    const m = planMonths(set);
    return `<div class="topic-prices ${cls}">${[
      ['Starter', f.starter, `Up to ${people.small} people who sign in`, m.starter],
      ['Advanced', f.advanced, `Up to ${people.small} people who sign in`, m.advanced],
      ['Team', f.team, `Up to ${people.team} people who sign in`, m.team],
    ].map(([name, amount, who, minor]) => `<div class="topic-price"><h3 class="t-h4">${name}</h3><p class="amount"><bdi>${esc(amount)}</bdi> <span>a month</span></p>${about(topic, minor)}<p>${who}</p></div>`).join('')}</div>`;
  };
  return `<section class="band navy section" id="price"><div class="inner stack center-items"><h2 class="t-section center">One Clear Price For Each Branch</h2>
<p class="topic-free">${c.icon('check', { size: 20 })}<span>No commission on bookings</span></p>
${tiles('p-std', c.plans.standard)}${countries.length ? tiles('p-low', c.plans.lower) : ''}
<p class="center narrow">Billed every 3, 6 or 12 months. Prices exclude VAT and other taxes. No contract and no automatic renewal.</p>
<div class="ctas">${start(c, topic, `${topic.path}-price`)}${button(c, { label: 'See All Prices', href: '/#pricing', kind: 'outline' })}</div></div></section>`;
}

export function topicMain(c, topic) {
  const row = (r, i) => `<section class="band ${i % 2 ? 'alt' : 'card'} section"><div class="inner topic-row${i % 2 ? ' turned' : ''}">
<div class="copy"><h2 class="t-section">${esc(r.h)}</h2><p class="t-lead">${esc(r.p)}</p><ul class="ticks">${r.ticks.map((t) => `<li>${c.icon('check', { size: 20 })}<span>${esc(t)}</span></li>`).join('')}</ul></div>
<div class="topic-shot">${picture(r.shot)}</div>
</div></section>`;
  const more = topic.more.map(([icon, h, p, paid]) => `<article class="small box"><span class="ico">${c.icon(icon, { size: 26 })}</span><h3 class="t-h4">${esc(h)}</h3><p>${esc(p)}${paid ? ` ${plus}` : ''}</p></article>`).join('');
  const price = c.plans ? priceBand(c, topic) : '';
  const faq = topic.faq.map(([q, a]) => `<details class="faq-item"><summary><span>${esc(q)}</span>${c.icon('plus', { size: 20, cls: 'plus' })}${c.icon('minus', { size: 20, cls: 'minus' })}</summary><p class="muted">${esc(a)}</p></details>`).join('');
  return `<section class="hero navy topic-hero" aria-labelledby="hero-title"><div class="inner hero-inner"><div class="topic-row">
<div class="copy"><p class="label">${esc(topic.eyebrow)}</p><h1 class="t-hero" id="hero-title">${esc(topic.h1)}</h1>${topic.world ? `<p class="topic-world"><a href="/">${esc(topic.world)}</a></p>` : ''}<p class="t-lead">${esc(topic.lead)}</p>
<div class="ctas">${start(c, topic, `${topic.path}-hero`)}${button(c, { label: c.t('auth.landing.demo'), href: c.wa(DEMO_TEXT), kind: 'outline', attrs: `${external}${waHref(c, DEMO_TEXT).replace(/^ href="[^"]*"/, '')} data-event="cta_book_demo"`, cls: 'wa-on' })}</div>
<ul class="checks">${['card', 'setup', 'export'].map((k) => `<li>${esc(c.t(`auth.landing.checks.${k}`))}</li>`).join('')}</ul></div>
<div class="topic-shot">${picture(topic.hero, true)}</div>
</div></div></section>
<main>
${topic.rows.map(row).join('\n')}
<section class="band ${topic.rows.length % 2 ? 'alt' : 'card'} section"><div class="inner stack-lg"><h2 class="t-section center">Also In Saloqo</h2><div class="smalls">${more}</div></div></section>
${price}
<section class="band card section faq" id="faq"><div class="inner stack"><h2 class="t-section center">Questions People Ask</h2><div class="faq-list">${faq}</div></div></section>
<section class="band alt section"><div class="inner stack center-items"><h2 class="t-section center">${esc(topic.final)}</h2>${start(c, topic, `${topic.path}-final`)}</div></section>
</main>`;
}

/** The page and its questions for search engines. */
export function topicData(c, topic, url) {
  const json = (o) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;
  return (
    json({ '@type': 'WebPage', name: topic.title, description: topic.description, url, inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: c.brand.appName, url: `${c.brand.website}/` } }) +
    json({ '@type': 'FAQPage', mainEntity: topic.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })
  );
}

/** The footer's cards that lead to these pages (owner, 31 Dec 2026): each with its salon type's own colour. The line under
 *  the name says the words people search for ("Barbershop software …"). In the other languages the cards say that the
 *  page is in English, until these pages are translated. */
const CARDS = [
  ['gents', 'barbershop-software'],
  ['ladies', 'beauty-salon-software'],
  ['wellness', 'spa-and-nail-salon-software'],
  ['pets', 'pet-grooming-software'],
  ['uae', 'salon-software-uae'],
];
export const topicCards = (c) => {
  const f = (key) => esc(c.t(`auth.landing.footer.salons.${key}`));
  const cards = CARDS.map(([key, path]) => {
    const topic = TOPICS.find((x) => x.path === path);
    return `<a class="kind k-${key}" href="${topicPath(topic)}"${c.lang === 'en' ? '' : ' hreflang="en"'}${topic === c.topic ? ' aria-current="page"' : ''}><span class="kind-top"><span class="own">${c.icon(topic.icon, { size: 24 })}</span>${c.icon('arrowRight', { size: 20, flip: true })}</span><span class="say"><b>${f(`${key}.name`)}</b><span>${f(`${key}.line`)}</span></span></a>`;
  }).join('');
  return `<section class="foot-part"><h2>${f('title')}</h2>${c.lang === 'en' ? '' : `<p class="in-english">${f('english')}</p>`}<div class="kinds">${cards}</div></section>`;
};

/** Stops the build when vercel.json does not serve one of these pages. */
export function checkTopicRoutes(vercel) {
  const rule = vercel.rewrites.find((r) => r.source.startsWith('/:topic('));
  const served = rule?.destination === '/site/:topic.html' ? rule.source.slice('/:topic('.length, -1).split('|') : [];
  const missing = TOPICS.filter((x) => !served.includes(x.path)).map(topicPath);
  if (missing.length) throw new Error(`vercel.json does not serve these pages (they would answer 404): ${missing.join(', ')}`);
}

/** The header and footer here: "#features" and the like are on the home page. */
export const onTopicPage = (html) => html.replace(/href="#(?!top|faq|price)([\w-]+)"/g, 'href="/#$1"');
