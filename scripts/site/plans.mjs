/**
 * Starter, Advanced and Team on the website (22 Dec 2026), once Console → Settings → Plans has them on sale
 * (price_list().new_plans); until then the page keeps the one price (sections-end.mjs). Both price lists are in the
 * page: the standard one shows, and a visitor in a lower-price country (Vercel's country, client.js) sees the lower one
 * first with "Your price is set by your salon's country."; /lower-prices always shows the lower one with its countries.
 * Each list says which one it is (27 Dec 2026): a reader of the text alone (an AI tool, a search engine) gets both.
 */
import { button, moreButton } from './sections-top.mjs';
import { esc, LANGUAGES, money, pathOf } from './text.mjs';

const PLANS = ['starter', 'advanced', 'team'];
const MONTHS = [3, 6, 12];
/** The countries named in "Lower prices in …" (the brief's four), while they are on the list. */
const NAMED = ['IN', 'PK', 'EG', 'BR'];
/** As the app's plan page (src/features/plan/PlanChooser.tsx POINTS). */
const POINTS = {
  starter: ['queue', 'sale', 'products', 'commission', 'money'],
  advanced: ['starter', 'pay', 'stock', 'prepaid', 'licences', 'reports'],
  team: ['advanced'],
};

export const lowerPath = (code) => `${code === 'en' ? '' : `/${code}`}/lower-prices`;

/** { standard, lower: { starter: { 3: {branch, person}, … }, … }, people, countries } or null while they are not on sale. */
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
  const lower = list('lower');
  if (!standard || !lower) return null;
  const included = (plan) => Number(row.plans.find((x) => x.list === 'standard' && x.plan === plan).included_people);
  return { standard, lower, people: { small: included('starter'), team: included('team') }, countries: row.lower_countries ?? [] };
}

const usd = (minor) => money(minor, 'USD');
/** A month's share of the 3-month price, which every "a month" on the page is. */
const monthMinor = (p) => Math.round(p[3].branch / 3);
const month = (p) => usd(monthMinor(p));
/** The same months in US cents, to say about how much they are in another money. */
export const planMonths = (set) => ({ starter: monthMinor(set.starter), advanced: monthMinor(set.advanced), team: monthMinor(set.team) });

/** The figures the questions and search engines use, for one list. */
export function planFigures(set) {
  return { starter: month(set.starter), advanced: month(set.advanced), team: month(set.team), extra: usd(Math.round(set.team[3].person / 3)), starterExtra: usd(Math.round(set.starter[3].person / 3)) };
}

/** What each price list is called: "Standard Prices" and "Lower Prices In 20 Countries". */
const listTitle = (c, list) => (list === 'lower' ? c.t('auth.landing.plans.lowerTitle', { count: c.plans.countries.length }) : c.t('auth.landing.plans.standardTitle'));

/** One text per list, each with the list's name before it; the page shows the visitor's (site.css). The same text for
 *  both, or no lower list, is written once. */
export const both = (c, pick) => {
  const [standard, lower] = [pick(planFigures(c.plans.standard)), pick(planFigures(c.plans.lower))];
  if (standard === lower || !c.plans.countries.length) return esc(standard);
  const one = (cls, list, text) => `<span class="${cls}"><strong>${esc(listTitle(c, list))}${c.lang === 'fr' ? '\u00a0' : ''}:</strong> ${esc(text)}</span>`;
  return `${one('p-std', 'standard', standard)} ${one('p-low', 'lower', lower)}`;
};

const names = (c, codes) => {
  const region = new Intl.DisplayNames([c.lang], { type: 'region' });
  return codes.map((code) => region.of(code) ?? code);
};
const joined = (c, list) => list.join(c.rtl ? '، ' : ', ');
/** The lower-price countries' names, A to Z in the page's language. */
const countryNames = (c) => names(c, c.plans.countries).sort((a, b) => a.localeCompare(b, c.lang));

function card(c, list, plan) {
  const t = c.t;
  const set = c.plans[list];
  const p = set[plan];
  const dark = plan === 'advanced';
  const MARK = '\u0000';
  const [before, after] = t('auth.landing.plans.month', { price: MARK }).split(MARK).map((w) => w.replace(/[\u2066-\u2069]/g, '').trim());
  const rest = (w) => (w ? `<span class="plan-rest">${esc(w)}</span>` : '');
  const extra = usd(Math.round(p[3].person / 3));
  const who = plan === 'team' ? t('auth.landing.plans.team', { people: c.plans.people.team, extra })
    : plan === 'starter' ? t('auth.landing.plans.starterWho', { people: c.plans.people.small, extra })
    : t('auth.landing.plans.upTo', { people: c.plans.people.small });
  const tick = `<span class="tick" style="--s:20px">${c.icon('check', { size: 12, stroke: 2.4 })}</span>`;
  return `<article class="plan box${dark ? ' dark' : ''}" data-testid="plan-${list}-${plan}">
<h3 class="t-h3">${esc(t(`plan.names.${plan}`))}</h3>
<p class="plan-price">${[rest(before), `<bdi class="amt">${esc(month(p))}</bdi>`, rest(after)].filter(Boolean).join(' ')}</p>
<p class="t-small muted">${esc(who)}</p>
<ul class="plan-lengths t-small"><li>${esc(t('auth.landing.plans.billed', { total: usd(p[3].branch) }))}</li><li>${esc(t('auth.landing.plans.six', { total: usd(p[6].branch) }))}</li><li>${esc(t('auth.landing.plans.twelve', { total: usd(p[12].branch) }))}</li></ul>
<p class="t-small plan-tax">${esc(t('plan.taxLine'))}</p>
<ul class="plan-points">${POINTS[plan].map((k) => `<li>${tick}<span>${esc(t(`plan.points.${k}`))}</span></li>`).join('')}</ul>
${button(c, { label: c.startLabel, href: '#types', kind: dark ? 'teal' : 'line', attrs: ` data-start="pricing-${plan}"`, cls: 'plan-btn' })}
</article>`;
}

/** The three cards of one list. `named` (the home page): the list's name above them, the lower one with its countries. */
const cards = (c, list, named = false) => {
  const lower = list === 'lower';
  const title = named && c.plans.countries.length
    ? `<div class="list-name center" data-testid="list-${list}"><h3 class="t-h3">${esc(listTitle(c, list))}</h3>${lower ? `<p class="t-small muted">${esc(joined(c, countryNames(c)))}</p>` : ''}</div>`
    : '';
  return `<div class="plans-wrap ${lower ? 'p-low' : 'p-std'}">${title}<div class="plans">${PLANS.map((p) => card(c, list, p)).join('')}</div></div>`;
};

/** The calculator. On a phone it opens with a button, and the starting price stands before it (owner, 31 Dec 2026); on a
 *  wider screen, and without the page script, it is simply there. */
function calculator(c) {
  const t = c.t;
  const from = (list) => esc(t('auth.landing.plans.compare.branch', { price: planFigures(c.plans[list]).starter }));
  const start = c.plans.countries.length ? `<span class="p-std">${from('standard')}</span><span class="p-low">${from('lower')}</span>` : from('standard');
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

const countryLine = (c) => {
  const { countries } = c.plans;
  const shown = NAMED.filter((code) => countries.includes(code));
  if (!shown.length || countries.length <= shown.length) return c.t('auth.landing.plans.lowerTitle', { count: countries.length });
  return c.t('auth.landing.plans.lowerLink', { countries: joined(c, names(c, shown)), count: countries.length - shown.length });
};

/** The home page's price section. */
export function planPricing(c) {
  const t = c.t;
  const lower = c.plans.countries.length > 0;
  return `<section class="band alt section pricing" id="pricing"><div class="inner stack center-items">
<p class="label center">${esc(t('auth.landing.nav.pricing'))}</p>
<h2 class="t-section center">${esc(t('auth.landing.pricing.title'))}</h2>
<p class="t-lead center" data-testid="landing-trial">${esc(t('auth.landing.pricing.trial'))}</p>
${lower ? `<p class="center p-low your-country" data-testid="your-country">${esc(t('auth.landing.plans.yourCountry'))} ${esc(t('auth.landing.plans.phone'))}</p>` : ''}
${cards(c, 'standard', true)}${lower ? cards(c, 'lower', true) : ''}
<p class="center t-small muted">${esc(t('auth.landing.plans.same'))}</p>
${lower ? `<a class="go p-std" href="${lowerPath(c.lang)}" data-testid="lower-link">${esc(countryLine(c))}${c.icon('chevronRight', { size: 18, flip: true })}</a><a class="go p-low" href="${pathOf(c.lang)}#pricing" data-standard>${esc(t('auth.landing.plans.seeStandard'))}${c.icon('chevronRight', { size: 18, flip: true })}</a>` : ''}
<p class="promises t-small center">${esc(t('auth.landing.pricing.promises'))}</p>
${calculator(c)}
</div></section>`;
}

/** /lower-prices: the countries and the three lower prices. */
export function lowerPrices(c) {
  const t = c.t;
  const list = countryNames(c);
  return `<section class="band alt section pricing" id="pricing"><div class="inner stack center-items">
<p class="label center">${esc(t('auth.landing.nav.pricing'))}</p>
<h1 class="t-section center">${esc(t('auth.landing.plans.lowerTitle', { count: list.length }))}</h1>
<p class="t-lead center your-country" data-testid="your-country">${esc(t('auth.landing.plans.yourCountry'))} ${esc(t('auth.landing.plans.phone'))}</p>
<ul class="country-list" data-testid="lower-countries">${list.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
<p class="center" data-testid="landing-trial">${esc(t('auth.landing.pricing.trial'))}</p>
${cards(c, 'lower')}
<p class="center t-small muted">${esc(t('auth.landing.plans.same'))}</p>
<a class="go" href="${pathOf(c.lang)}?prices=standard#pricing">${esc(t('auth.landing.plans.seeStandard'))}${c.icon('chevronRight', { size: 18, flip: true })}</a>
<p class="promises t-small center">${esc(t('auth.landing.pricing.promises'))}</p>
${calculator(c)}
</div></section>`;
}

/** What the page script needs: both lists in cents, the countries and the words. */
export const planScript = (c, raw) =>
  c.plans && {
    standard: c.plans.standard,
    lower: c.plans.lower,
    small: c.plans.people.small,
    team: c.plans.people.team,
    countries: c.plans.countries,
    month: raw('auth.landing.plans.month'),
  };

/** The header and footer on /lower-prices: "#types" and the like are on the home page, languages keep the page. */
export function onLowerPage(html, lang) {
  let out = html.replace(/href="#(?!pricing|top)([\w-]+)"/g, `href="${pathOf(lang)}#$1"`);
  for (const l of LANGUAGES) out = out.replaceAll(`href="${pathOf(l.code)}" hreflang=`, `href="${lowerPath(l.code)}" hreflang=`);
  return out;
}

/**
 * The plans for search engines (head.mjs): the standard price of each, a month a branch as the page's big figure, never
 * the lower one; how it is billed beside it. Before 27 Dec 2026 `price` was the 3-month total.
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
      description: [t('auth.landing.plans.standardTitle'), t('auth.landing.plans.month', { price: usd(Math.round(p[3].branch / 3)) }), who, t('auth.landing.plans.billed', { total: usd(p[3].branch) }), t('plan.taxLine')]
        .map((w) => w.replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ').replace(/[.।۔]$/, '')).join(' · '),
      priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: 'USD', unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' }, valueAddedTaxIncluded: false },
    };
  });
}
