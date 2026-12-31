/**
 * "Why salons choose Saloqo" (full update brief, pricing; owner's fix list #1, 26 Oct 2026): Saloqo next to "many salon
 * apps", the brief's seven soft rows, no app named. Visitors in the UAE only (`.uae`, by country): the rows about other
 * apps describe the UAE market ("usually English and Arabic"); the branch row is the USD price every visitor sees. On a phone three rows show and the rest
 * wait behind "Compare all" (owner's fix list round 2, B3).
 */
import { FIGS, withFigs } from './plans.mjs';
import { moreButton } from './sections-top.mjs';
import { esc } from './text.mjs';

const ROWS = ['locked', 'branch', 'commission', 'languages', 'closing', 'reminders', 'contract'];
/** The rows a phone shows first (the brief's three). */
const FIRST = ['commission', 'branch', 'closing'];

export function compare(c) {
  if (!c.prices && !c.plans) return '';
  const t = c.t;
  const k = (key) => `auth.landing.compare.${key}`;
  const us = (row) =>
    c.plans && row === 'branch'
      ? t('auth.landing.plans.compare.branch', { price: FIGS.starter })
      : c.plans && row === 'reminders'
        ? t('auth.landing.plans.compare.reminders')
        : row === 'branch' ? t(k('rows.branch.us'), { price: c.prices.price, people: c.prices.people }) : t(k(`rows.${row}.us`));
  const tick = c.icon('check', { size: 16, stroke: 2.6 });
  // With Starter, Advanced and Team some features do need a higher plan: that row goes.
  const rows = ROWS.filter((row) => !(c.plans && row === 'locked')).map(
    (row) => `<tr${FIRST.includes(row) ? '' : ' class="more-extra"'}><th scope="row">${esc(t(k(`rows.${row}.label`)))}</th>
<td class="us"><span class="mark">${tick}</span><span>${c.plans ? withFigs(c, us(row)) : esc(us(row))}</span></td>
<td class="them">${esc(t(k(`rows.${row}.them`)))}</td></tr>`,
  ).join('\n');
  return `<section class="band card section rule-top compare uae" aria-labelledby="compare-title"><div class="inner stack" data-more>
<h2 class="t-section center" id="compare-title">${esc(t(k('title')))}</h2>
<div class="compare-scroll"><table class="compare-table">
<thead><tr><td></td><th scope="col" class="us">${esc(c.brand.appName)}</th><th scope="col" class="them">${esc(t(k('them')))}</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>
${moreButton(c, 'compare')}
</div></section>`;
}
