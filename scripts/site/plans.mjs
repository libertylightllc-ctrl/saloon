/**
 * Starter, Advanced and Team on the website (22 Dec 2026), once Console → Settings → Plans has them on sale
 * (price_list().new_plans); until then the page keeps the one price (sections-end.mjs).
 *
 * Prices by country (owner, 31 Dec 2026): each visitor sees only the price for their own country. The page is built with
 * the standard prices alone; its script asks /api/prices for the visitor's country, or the one picked under "Change
 * Country", and fills in every amount (the elements with data-fig). Nothing on the website, seen or hidden, says that
 * another country pays less, or which.
 */
import { readFileSync } from 'node:fs';

import { button, moreButton } from './sections-top.mjs';
import { esc, money } from './text.mjs';

const PLANS = ['starter', 'advanced', 'team'];
const MONTHS = [3, 6, 12];
/** As the app's plan page (src/features/plan/PlanChooser.tsx POINTS). */
const POINTS = {
  starter: ['queue', 'sale', 'products', 'commission', 'money'],
  advanced: ['starter', 'pay', 'stock', 'prepaid', 'licences', 'reports'],
  team: ['advanced'],
};

/** { standard: { starter: { 3: {branch, person}, … }, … }, people } or null while they are not on sale. */
export function planSet(row) {
  if (!row?.new_plans || !Array.isArray(row.plans)) return null;
  const list = (name) => {
    const out = {};
    for (const plan of PLANS) {
      out[plan] = {};
      for (const months of MONTHS) {
        const p = row.plans.find((x) => x.list === name && x.plan === plan && Number(x.months) === months);
        if (!p) return null;
        out[plan][months] = { branch: Number(p.branch_minor), person: Number(p.person_minor) };
      }
    }
    return out;
  };
  const standard = list('standard');
  if (!standard) return null;
  const included = (plan) => Number(row.plans.find((x) => x.list === 'standard' && x.plan === plan).included_people);
  return { standard, people: { small: included('starter'), team: included('team') } };
}

const usd = (minor) => money(minor, 'USD');
/** One amount of a plan, in US cents: its month (a third of the 3-month price, which every "a month" on the page is), each
 *  person more a month ("x"), or a whole length ("3", "6", "12"). As client.js. */
const minorOf = (set, plan, k) => (k === 'm' ? Math.round(set[plan][3].branch / 3) : k === 'x' ? Math.round(set[plan][3].person / 3) : set[plan][k].branch);
const month = (p) => usd(Math.round(p[3].branch / 3));

/** An amount inside a sentence: a mark that `withFigs` turns into an element the page script can fill in. */
export const fig = (plan, k) => `\u0001${plan}.${k}\u0002`;
/** The text made safe for HTML, with its marks as elements holding the standard price. */
export const withFigs = (c, text, cls = '') =>
  esc(text).replace(/\u0001(\w+)\.(\w+)\u0002/g, (_, plan, k) => `<bdi${cls ? ` class="${cls}"` : ''} data-fig="${plan}.${k}">${usd(minorOf(c.plans.standard, plan, k))}</bdi>`);
/** As planFigures, for sentences on the page. */
export const FIGS = { starter: fig('starter', 'm'), advanced: fig('advanced', 'm'), team: fig('team', 'm'), extra: fig('team', 'x'), starterExtra: fig('starter', 'x') };
/** "about AED 37 a month": the same amount in another money at its fixed rate, in whole units. */
export const aboutFig = (c, plan, currency, rate) =>
  `<span data-fig="${plan}.m" data-currency="${currency}" data-rate="${rate}">${currency}\u00a0${Math.round((minorOf(c.plans.standard, plan, 'm') * rate) / 100)}</span>`;
/** The figures the questions and search engines use, for one list. */
export function planFigures(set) {
  return { starter: month(set.starter), advanced: month(set.advanced), team: month(set.team), extra: usd(Math.round(set.team[3].person / 3)), starterExtra: usd(Math.round(set.starter[3].person / 3)) };
}

/** Under the prices: whose they are, and the choice of another country (the page script fills it in). All countries, A to
 *  Z in the page's language, without a word about their prices. */
const COUNTRIES = JSON.parse(readFileSync(new URL('../../src/config/siteCountries.json', import.meta.url), 'utf8'));
export function countryPick(c) {
  const t = c.t;
  const region = new Intl.DisplayNames([c.lang], { type: 'region' });
  const the = c.lang === 'en' ? COUNTRIES.the.split(' ') : [];
  const options = COUNTRIES.codes
    .split(' ')
    // The Hindi sign for a shortened word is not in our font (font-cuts.mjs): a full stop, as people type it.
    .map((code) => [code, (region.of(code) ?? code).replace(/॰/g, '.')])
    .sort((a, b) => a[1].localeCompare(b[1], c.lang))
    .map(([code, name]) => `<option value="${code}"${the.includes(code) ? ` data-in="the ${esc(name)}"` : ''}>${esc(name)}</option>`)
    .join('');
  return `<div class="price-country" data-testid="price-country"><p class="center" data-country-line aria-live="polite">${esc(t('auth.landing.plans.chooseLine'))}</p>
<label class="country-pick"><span>${esc(t('auth.landing.plans.changeCountry'))}</span><select data-country autocomplete="off"><option value="" disabled selected>${esc(t('auth.landing.plans.choose'))}</option>${options}</select></label></div>`;
}

function card(c, plan) {
  const t = c.t;
  const dark = plan === 'advanced';
  const MARK = '\u0000';
  const [before, after] = t('auth.landing.plans.month', { price: MARK }).split(MARK).map((w) => w.replace(/[\u2066-\u2069]/g, '').trim());
  const rest = (w) => (w ? `<span class="plan-rest">${esc(w)}</span>` : '');
  const extra = fig(plan, 'x');
  const who = plan === 'team' ? t('auth.landing.plans.team', { people: c.plans.people.team, extra })
    : plan === 'starter' ? t('auth.landing.plans.starterWho', { people: c.plans.people.small, extra })
    : t('auth.landing.plans.upTo', { people: c.plans.people.small });
  const tick = `<span class="tick" style="--s:20px">${c.icon('check', { size: 12, stroke: 2.4 })}</span>`;
  return `<article class="plan box${dark ? ' dark' : ''}" data-testid="plan-${plan}">
<h3 class="t-h3">${esc(t(`plan.names.${plan}`))}</h3>
<p class="plan-price">${[rest(before), withFigs(c, fig(plan, 'm'), 'amt'), rest(after)].filter(Boolean).join(' ')}</p>
<p class="t-small muted">${withFigs(c, who)}</p>
<ul class="plan-lengths t-small"><li>${withFigs(c, t('auth.landing.plans.billed', { total: fig(plan, '3') }))}</li><li>${withFigs(c, t('auth.landing.plans.six', { total: fig(plan, '6') }))}</li><li>${withFigs(c, t('auth.landing.plans.twelve', { total: fig(plan, '12') }))}</li></ul>
<p class="t-small plan-tax">${esc(t('plan.taxLine'))}</p>
<ul class="plan-points">${POINTS[plan].map((k) => `<li>${tick}<span>${esc(t(`plan.points.${k}`))}</span></li>`).join('')}</ul>
${button(c, { label: c.startLabel, href: '#types', kind: dark ? 'teal' : 'line', attrs: ` data-start="pricing-${plan}"`, cls: 'plan-btn' })}
</article>`;
}

/** The calculator. On a phone it opens with a button, and the starting price stands before it (owner, 31 Dec 2026); on a
 *  wider screen, and without the page script, it is simply there. */
function calculator(c) {
  const t = c.t;
  const start = withFigs(c, t('auth.landing.plans.compare.branch', { price: FIGS.starter }));
  const options = (list) => list.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  const range = (n) => Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]);
  const select = (name, label, list) => `<label><span>${esc(label)}</span><select name="${name}" data-calc="${name}">${options(list)}</select></label>`;
  const rows = Array.from({ length: 10 }, (_, i) => {
    const k = i + 1;
    return `<div class="calc-branch" data-branch-row="${k}"${k > 1 ? ' hidden' : ''}><span class="calc-branch-name" data-branch-name hidden>${esc(t('auth.landing.calc.branchRow', { n: k }))}</span><label><span>${esc(t('auth.landing.calc.people'))}</span><select name="people${k}" data-calc-people="${k}">${options(range(20))}</select></label><output class="calc-branch-price" data-branch-price="${k}"></output></div>`;
  }).join('');
  return `<div class="calc-more" data-more><p class="start-price center" data-testid="start-price">${start}</p>
<form class="calc box more-extra" data-calc-form aria-labelledby="calc-title" onsubmit="return false">
<h3 class="t-h3" id="calc-title">${esc(t('auth.landing.calc.title'))}</h3>
<div class="calc-fields">${select('plan', t('auth.landing.plans.plan'), PLANS.map((p) => [p, t(`plan.names.${p}`)]))}${select('branches', t('auth.landing.calc.branches'), range(10))}${select('months', t('auth.landing.calc.length'), MONTHS.map((m) => [m, t(`plan.length.${m}`)]))}</div>
<div class="calc-branches">${rows}</div>
<p class="calc-who t-small">${esc(t('auth.landing.calc.whoCounts'))}</p>
<p class="t-small" data-calc-team hidden>${esc(t('auth.landing.plans.needsTeam'))}</p>
<p class="t-small" data-calc-small hidden>${esc(t('auth.landing.plans.teamSmall'))}</p>
<output class="calc-out" data-calc-out aria-live="polite"><strong data-calc-total></strong><span data-calc-each></span></output>
<p class="calc-who t-small">${esc(t('plan.taxLine'))}</p>
</form>${moreButton(c, 'calc', t('auth.landing.calc.title'))}</div>`;
}

/** The home page's price section. */
export function planPricing(c) {
  const t = c.t;
  return `<section class="band alt section pricing" id="pricing"><div class="inner stack center-items">
<p class="label center">${esc(t('auth.landing.nav.pricing'))}</p>
<h2 class="t-section center">${esc(t('auth.landing.pricing.title'))}</h2>
<p class="t-lead center" data-testid="landing-trial">${esc(t('auth.landing.pricing.trial'))}</p>
<div class="plans-wrap"><div class="plans">${PLANS.map((p) => card(c, p)).join('')}</div></div>
${countryPick(c)}
<p class="center t-small muted">${esc(t('auth.landing.plans.follows'))}</p>
<p class="center t-small muted">${esc(t('auth.landing.plans.same'))}</p>
<p class="promises t-small center">${esc(t('auth.landing.pricing.promises'))}</p>
${calculator(c)}
</div></section>`;
}

/** What the page script needs: the standard prices in cents, how many people a branch includes, and the words. */
export const planScript = (c, raw) =>
  c.plans && {
    set: c.plans.standard,
    small: c.plans.people.small,
    team: c.plans.people.team,
    month: raw('auth.landing.plans.month'),
    forCountry: raw('auth.landing.plans.forCountry'),
  };

/**
 * The plans for search engines (head.mjs): the standard price of each, a month a branch as the page's big figure;
 * how it is billed beside it. Before 27 Dec 2026 `price` was the 3-month total.
 */
export function planOffers(c, url) {
  const t = c.t;
  const { standard, people } = c.plans;
  const amount = (minor) => (minor / 100).toFixed(2);
  return PLANS.map((plan) => {
    const p = standard[plan];
    const extra = usd(Math.round(p[3].person / 3));
    const who = plan === 'team' ? t('auth.landing.plans.team', { people: people.team, extra })
      : plan === 'starter' ? t('auth.landing.plans.starterWho', { people: people.small, extra })
      : t('auth.landing.plans.upTo', { people: people.small });
    const price = amount(Math.round(p[3].branch / 3));
    return {
      '@type': 'Offer',
      name: t(`plan.names.${plan}`),
      price,
      priceCurrency: 'USD',
      url: `${url}#pricing`,
      description: [t('auth.landing.plans.month', { price: usd(Math.round(p[3].branch / 3)) }), who, t('auth.landing.plans.billed', { total: usd(p[3].branch) }), t('plan.taxLine')]
        .map((w) => w.replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ').replace(/[.।۔]$/, '')).join(' · '),
      priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: 'USD', unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' }, valueAddedTaxIncluded: false },
    };
  });
}
