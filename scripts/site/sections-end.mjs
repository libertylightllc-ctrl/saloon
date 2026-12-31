/**
 * The website home page, bottom half, as plain HTML (website brief 4.1): salon type, steps, price, questions, the
 * last call, the footer and the phone's sticky bar. Prices are in USD for every visitor (global pricing brief of
 * 12 Dec 2026, A1.3).
 */
import { readFileSync } from 'node:fs';

import { FIGS, planFigures, planPricing, withFigs, priceLater } from './plans.mjs';
import { button, logo, moreButton, waHref } from './sections-top.mjs';
import { esc, LANGUAGES, pathOf } from './text.mjs';
import { mark } from './icons.mjs';
import { topicCards } from './topics.mjs';

const external = ' target="_blank" rel="noopener noreferrer"';

/** The five salon types (brief 5.4; pet grooming, Release 6): a white card with a band on top in the type's tint and its icon on a square in
 *  the type's colour (owner's brief of 13 Dec 2026, part 3; the colours are midnight.json's <type>-accent and
 *  <type>-tint, site.css), with its short description; two by two on a phone, the last one across. The one tapped has a navy border and a
 *  mint tick (client.js); none looks chosen before a tap (the owner, 14 Dec 2026). */
const TYPES = { gents: 'scissors', ladies: 'sparkles', unisex: 'users', wellness: 'flower', pets: 'paw' };

export function types(c) {
  const t = c.t;
  const card = (mode) => `<a class="type-card" href="/sign-up" data-type="${mode}">
<span class="type-mark" aria-hidden="true">${c.icon('check', { size: 16, stroke: 2.6 })}</span>
<span class="type-top"><span class="type-icon">${c.icon(TYPES[mode], { size: 24 })}</span></span>
<span class="type-words"><span class="type-name">${esc(t(`auth.salonType.${mode}`))}</span><span class="muted type-desc">${esc(t(`auth.welcome.${mode}`))}</span></span>
<span class="go">${esc(t('auth.landing.choose'))}${c.icon('chevronRight', { size: 18, flip: true })}</span></a>`;
  return `<section class="band alt section types" id="types"><div class="inner stack-lg">
<div class="head"><h2 class="t-section center">${esc(t('auth.landing.typeTitle'))}</h2><p class="t-lead center">${esc(t('auth.welcome.subtitle'))}</p></div>
<div class="type-cards">${Object.keys(TYPES).map(card).join('')}</div>
</div></section>`;
}

/** "Up and running in minutes"; not on a phone (owner's fix list round 2, Part B: a shorter page), where the sign-up
 *  itself walks through the same steps. Numbered 1, 2, 3 (global pricing brief, A4.8). */
export function steps(c) {
  const items = [1, 2, 3].map((n) => `<li><span class="num" aria-hidden="true">${n}</span><span class="step-text">${esc(c.t(`auth.landing.steps.${n}`))}</span></li>`).join('');
  return `<section class="band card section steps not-phone"><div class="inner stack-lg"><h2 class="t-section center">${esc(c.t('auth.landing.stepsTitle'))}</h2><ol class="step-list">${items}</ol></div></section>`;
}

/** A text with the USD prices filled in (nothing without prices). */
const priced = (c, pick) => (c.prices ? esc(pick(c.prices)) : '');

const LENGTH_LABEL = { 1: 'auth.landing.pricing.monthly', 6: 'auth.landing.pricing.sixMonths', 12: 'auth.landing.pricing.twelveMonths' };

/**
 * One billing length's card (premium redesign, Part 3.7): monthly and 6 months white, 12 months navy; the saving as a
 * badge ("Save 10%", "2 months free"); the price in Fraunces, with the rest of its line smaller ("USD 13.99 a month").
 */
function planCard(c, i) {
  const t = c.t;
  const length = c.prices.lengths[i];
  const dark = length.months === 12;
  const badge = length.saveBps
    ? t('auth.landing.pricing.saveBadge', { percent: Math.round(length.saveBps / 100) })
    : length.freeMonths
      ? t('auth.landing.pricing.freeBadge', { count: length.freeMonths })
      : '';
  // The amount big and the words around it as the language writes them: "{{price}} a month" → [amount] a month.
  const MARK = '\u0000';
  const words = length.saveBps || length.freeMonths ? MARK : t('auth.landing.pricing.aMonth', { price: MARK });
  // The translator wraps values in direction marks in Arabic and Urdu; the amount keeps its direction with <bdi>.
  const [before, after] = words.split(MARK).map((w) => w.replace(/[\u2066-\u2069]/g, '').trim());
  const rest = (w) => (w ? `<span class="plan-rest">${esc(w)}</span>` : '');
  const amount = `<bdi class="amt">${esc(length.total)}</bdi>`;
  return `<article class="plan box${dark ? ' dark' : ''}" data-testid="plan-${length.months}">
<div class="plan-top"><h3 class="t-h3">${esc(t(LENGTH_LABEL[length.months]))}</h3>${badge ? `<p class="badge">${esc(badge)}</p>` : ''}</div>
<p class="plan-price">${[rest(before), amount, rest(after)].filter(Boolean).join(' ')}</p>
<p class="t-small muted">${esc(t('auth.landing.pricing.per', { people: c.prices.people }))} · ${priced(c, (p) => t('auth.landing.pricing.extra', { price: p.extra }))}</p>
${button(c, { label: c.startLabel, href: '#types', kind: dark ? 'teal' : 'line', attrs: ` data-start="pricing-${length.months}"`, cls: 'plan-btn' })}
</article>`;
}

/** One branch per salon until "Add a branch" ships (src/config/pricing.ts MULTI_BRANCH): no multi-branch claims. */
const MULTI = JSON.parse(readFileSync(new URL('../../src/config/pricing.json', import.meta.url), 'utf8')).multiBranch;

const FEATURES = ['queue', 'bookingPage', 'sale', 'closing', 'roles', 'payroll', 'stock', 'reminders', 'books', ...(MULTI ? ['branches'] : []), 'languages'];

/** Price: the three billing lengths (one sideways row on a phone, owner's fix list round 2, B2), the per-day line,
 *  every feature (behind "See everything included" on a phone) and the price calculator. */
export function pricing(c) {
  if (c.plans) return planPricing(c);
  if (!c.prices) return '';
  const t = c.t;
  const tick = `<span class="tick" style="--s:22px">${c.icon('check', { size: 13, stroke: 2.4 })}</span>`;
  const feature = (k) => esc(t(`auth.landing.pricing.features.${k}`));
  const select = (name, label, options) =>
    `<label><span>${esc(label)}</span><select name="${name}" data-calc="${name}">${options.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>`;
  const range = (n) => Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]);
  // One row per branch (Release 3.1, G): its name when there are several, its staff who sign in, and its price; the
  // page script shows as many rows as branches. The first keeps data-calc="people" (one branch, as before). No fixed
  // examples under them: they clashed with the branches chosen (owner, 20 Dec 2026); each row shows its own price.
  const branchRows = (n) =>
    Array.from({ length: n }, (_, i) => {
      const k = i + 1;
      const people = `<select name="people${k}" data-calc-people="${k}"${k === 1 ? ' data-calc="people"' : ''}>${range(20).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>`;
      return `<div class="calc-branch" data-branch-row="${k}"${k > 1 ? ' hidden' : ''}><span class="calc-branch-name" data-branch-name hidden>${esc(t('auth.landing.calc.branchRow', { n: k }))}</span><label><span>${esc(t('auth.landing.calc.people'))}</span>${people}</label><output class="calc-branch-price" data-branch-price="${k}"></output></div>`;
    }).join('');
  return `<section class="band alt section pricing" id="pricing"><div class="inner stack center-items">
<p class="label center">${esc(t('auth.landing.nav.pricing'))}</p>
<h2 class="t-section center">${esc(t('auth.landing.pricing.title'))}</h2>
<p class="t-lead center" data-testid="landing-trial">${esc(t('auth.landing.pricing.trial'))}</p>
<div class="plans-wrap"><div class="plans">${c.prices.lengths.map((_, i) => planCard(c, i)).join('')}</div></div>
<p class="promises t-small center">${esc(t('auth.landing.pricing.promises'))}</p>
<p class="per-day center" data-testid="landing-per-day">${priced(c, (p) => t('auth.landing.pricing.perDay', { price: p.perDay }))}</p>
<div class="every-plan" data-more><div class="every-list more-extra"><h3 class="t-h3 center">${esc(t('auth.landing.pricing.everyPlan'))}</h3>
<ul class="feature-list">${FEATURES.map((k) => `<li>${tick}<span>${feature(k)}</span></li>`).join('')}</ul></div>
<p class="center muted">${esc(t('auth.landing.pricing.inEveryPlan'))}</p>${moreButton(c, 'included')}</div>
<div class="calc-more" data-more><form class="calc box more-extra" data-calc-form aria-labelledby="calc-title" onsubmit="return false">
<h3 class="t-h3" id="calc-title">${esc(t('auth.landing.calc.title'))}</h3>
<div class="calc-fields">
${MULTI ? select('branches', t('auth.landing.calc.branches'), range(10)) : ''}
${select('months', t('auth.landing.calc.length'), c.prices.lengths.map((l) => [l.months, t(LENGTH_LABEL[l.months])]))}
</div>
<div class="calc-branches">${branchRows(MULTI ? 10 : 1)}</div>
<p class="calc-who t-small">${esc(t('auth.landing.calc.whoCounts'))}</p>
<output class="calc-out" data-calc-out aria-live="polite"><strong data-calc-total></strong><span data-calc-each></span></output>
</form>${moreButton(c, 'calc', t('auth.landing.calc.title'))}</div>
</div></section>`;
}

/** "Your data is safe" (facts the code shows) and "Works in your browser"; not on a phone, where the FAQ's "Is my data
 *  safe?" and the hero say the same (owner's fix list round 2, Part B: a shorter page). */
export function trust(c) {
  const t = c.t;
  const items = ['https', 'separate', 'roles', 'export'].map((k) => `<li>${c.icon('shield', { size: 18 })}<span>${esc(t(`auth.landing.safe.${k}`))}</span></li>`).join('');
  return `<section class="band card section rule-top trust-band not-phone" aria-labelledby="safe-title"><div class="inner trust-grid">
<div><h2 class="t-h2" id="safe-title">${esc(t('auth.landing.safe.title'))}</h2><ul class="safe-list">${items}</ul></div>
<div class="browser"><span class="round-icon">${c.icon('smartphone', { size: 20 })}</span><h2 class="t-h2">${esc(t('auth.landing.browser.title'))}</h2><p class="muted">${esc(t('auth.landing.browser.body'))}</p></div>
</div></section>`;
}

/** The questions, in order (as src/features/landing/Faq.tsx FAQ_KEYS). */
export const FAQ_KEYS = ['price', 'free', ...(MULTI ? ['branches'] : []), 'cost', 'card', 'staffSignIn', 'languages', 'types', 'data', 'staff', 'printer', 'devices', 'homeScreen', 'bookingApp', 'countries'];
const PRICED = ['price', 'branches', 'cost'];

/** "How long is it free?" from the settings (owner's fix list round 2, A2): a new salon's days, then what happens
 *  after; [first, rest], or null when the build could not read the settings. */
function freeParts(c) {
  if (c.freeDays == null) return null;
  return [c.freeDays > 0 ? c.t('auth.landing.faq.free.newDays', { count: c.freeDays }) : '', c.t('auth.landing.faq.free.rest')];
}

/** The price questions with the new plans, from one list's figures. */
const planAnswer = (c, k, figures) => c.t(`auth.landing.plans.faq.${k}`, figures);

/** One answer as plain text, with one region's prices (`p` a price set, or null without prices). */
export function faqAnswer(c, k, p) {
  if (c.plans && PRICED.includes(k)) return planAnswer(c, k, planFigures(c.plans.standard));
  if (PRICED.includes(k) && !p) return c.t('auth.landing.faq.price.aNoPrice');
  if (k === 'free' && freeParts(c)) return freeParts(c).filter(Boolean).join(' ');
  return c.t(`auth.landing.faq.${k}.a`, { price: p?.price ?? '', people: c.prices?.people ?? 4, extra: p?.extra ?? '' });
}

export const faqQuestion = (c, k) => c.t(`auth.landing.faq.${k}.q`);

/** On a phone the first questions show and the rest wait behind "More questions" (owner's fix list round 2, B4); every
 *  question stays in the page and in the search engines' FAQ (head.mjs). */
const FAQ_FIRST = 6;

export function faq(c) {
  const items = FAQ_KEYS.map((k, i) => {
    let answer = PRICED.includes(k) && c.plans ? withFigs(c, planAnswer(c, k, FIGS)) : PRICED.includes(k) && c.prices ? priced(c, (p) => faqAnswer(c, k, p)) : esc(faqAnswer(c, k, null));
    return `<details class="faq-item${i < FAQ_FIRST ? '' : ' more-extra'}" data-faq="${k}"><summary><span>${esc(faqQuestion(c, k))}</span>${c.icon('plus', { size: 20, cls: 'plus' })}${c.icon('minus', { size: 20, cls: 'minus' })}</summary><p class="muted">${answer}</p>${c.plans && PRICED.includes(k) && answer.includes('data-fig') ? priceLater(c, 'muted') : ''}</details>`;
  }).join('');
  return `<section class="band alt section faq" id="faq"><div class="inner stack" data-more><h2 class="t-section center">${esc(c.t('auth.landing.faq.title'))}</h2><div class="faq-list">${items}</div>${moreButton(c, 'questions')}</div></section>`;
}

export function finalCall(c) {
  return `<section class="band navy section final" id="final"><div class="inner stack center-items">
<h2 class="t-section center">${esc(c.t('auth.landing.finalTitle'))}</h2>
<p class="t-lead center narrow">${esc(c.t('auth.landing.finalLead'))}</p>
${button(c, { label: c.startLabel, href: '#types', icon: 'chevronRight', attrs: ' data-start="final"' })}
</div></section>`;
}

const SOCIAL = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', facebook: 'Facebook' };
/** The social profiles in the footer's order (Instagram first); the structured data's `sameAs` lists them the same way,
 *  only those set in src/config/site.json. */
export const SOCIAL_ORDER = ['instagram', 'tiktok', 'linkedin', 'youtube', 'facebook'];
/** The profiles with a big button of their own in the footer (scripts/site/icons.mjs draws their marks). */
const MARKED = ['instagram', 'facebook'];

/** A WhatsApp link with the message from Console → Settings → Contact, shown only while a number is set (see waHref). */
const whatsappLink = (c, cls, attrs, inner) => `<a class="${cls ? `${cls} ` : ''}wa-on"${waHref(c)}${attrs}>${inner}</a>`;

/**
 * "© 2026 <legal name> · Saloqo is a product of <legal name>, <free zone>, Dubai, UAE" once Console → Settings →
 * Company has a name (still-open brief of 29 Nov 2026, Part 1.2; the Arabic page uses the Arabic name when it is set),
 * "© 2026 Saloqo" until then. As the build read it; the page script reads it again when the page opens (client.js).
 */
export function companyLine(c) {
  const co = c.company;
  const name = ((c.lang === 'ar' && co?.company_name_ar?.trim()) || co?.company_name?.trim() || '');
  if (!name) return `© ${c.year} ${c.brand.appName}`;
  const zone = co.company_authority?.trim() ?? '';
  const product = zone
    ? c.t('auth.landing.footer.productOf', { app: c.brand.appName, company: name, zone })
    : c.t('auth.landing.footer.productOfNoZone', { app: c.brand.appName, company: name });
  return `© ${c.year} ${c.rtl ? `\u2068${name}\u2069` : name} · ${product}`;
}

/**
 * The footer (owner, 31 Dec 2026), dark navy, the same on every page of the website: the logo and who Saloqo is for;
 * four big ways to talk to us; a card for each kind of salon (topics.mjs); two short lists; the languages; the company.
 */
export function footer(c) {
  const t = c.t;
  const f = (key) => esc(t(`auth.landing.footer.${key}`));
  const langs = LANGUAGES.map((l) => `<a href="${pathOf(l.code)}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}"${l.code === c.lang ? ' aria-current="page"' : ''}>${esc(l.name)}</a>`).join('');
  // The support email from Console → Settings → Company when it is set (Part 1.1), else the app's own.
  const supportEmail = c.company?.support_email || c.brand.supportEmail;
  const say = (name, title, line) => `${mark(name)}<span class="say"><b>${title}</b><span>${line}</span></span>`;
  const social = SOCIAL_ORDER.map((k) => [k, c.site.social?.[k]]).filter(([, url]) => url);
  const talk = [
    // WhatsApp while a number is set in Console → Settings → Contact.
    whatsappLink(c, 'talk', `${external} data-event="cta_whatsapp"`, say('whatsapp', 'WhatsApp', f('talk.whatsapp'))),
    ...social.filter(([k]) => MARKED.includes(k)).map(([k, url]) => `<a class="talk" href="${esc(url)}"${external}>${say(k, SOCIAL[k], f(`talk.${k}`))}</a>`),
    supportEmail.endsWith('@example.com') ? '' : `<a class="talk" href="mailto:${esc(supportEmail)}" data-support-email>${say('email', f('talk.email'), `<bdi data-support-email-text>${esc(supportEmail)}</bdi>`)}</a>`,
  ].join('');
  const words = social.filter(([k]) => !MARKED.includes(k)).map(([k, url]) => `<a href="${esc(url)}"${external}>${SOCIAL[k]}</a>`).join('');
  const list = (title, links) => `<nav class="foot-list" aria-label="${title}"><h2>${title}</h2>${links}</nav>`;
  const logoImage = logo('logo-light', 36, c.brand.appName, ' loading="lazy" decoding="async"');
  return `<footer class="band navy footer"><div class="inner foot">
<div class="foot-brand">${logoImage ? `<a class="footer-logo" href="${pathOf(c.lang)}">${logoImage}</a>` : ''}
<p class="areas">${f('global')}</p>
<p class="made-in">${c.icon('mapPin', { size: 18 })}<span>${esc(t('auth.landing.footer.madeIn', { place: t('auth.landing.footer.place') }))}</span></p></div>
<section class="foot-part"><h2>${f('talk.title')}</h2><div class="talks">${talk}</div></section>
${topicCards(c)}
<div class="foot-end">
${list(esc(c.brand.appName), `<a href="#features">${esc(t('auth.landing.nav.features'))}</a><a href="#pricing">${f('prices')}</a><a href="#faq">${f('questions')}</a><a href="/sign-in" data-keep-lang>${esc(t('auth.landing.signIn'))}</a>${words}`)}
${list(f('help'), `<a href="/contact" data-keep-lang>${esc(t('support.contactTitle'))}</a><a href="/privacy" data-keep-lang>${esc(t('legal.privacy.title'))}</a><a href="/terms" data-keep-lang>${esc(t('legal.terms.title'))}</a>`)}
<nav class="langs" aria-label="${esc(t('language.title'))}"><h2>${c.icon('languages', { size: 18 })}${esc(t('language.title'))}</h2><div>${langs}</div></nav>
</div>
<p class="company"><span data-company-line>${esc(companyLine(c))}</span></p>
</div></footer>`;
}

/** A round WhatsApp button in the corner (it goes away over the footer, client.js: no word is ever under it), navy with a mint icon (bottom right; bottom left in Arabic and Urdu), while a
 *  number is set. */
export function floating(c) {
  return whatsappLink(c, 'wa-round floating', `${external} aria-label="${esc(c.t('auth.landing.whatsapp'))}" data-event="cta_whatsapp"`, c.icon('messageCircle', { size: 26 }));
}
