/**
 * The app pictures and the "See how it works" tour (full update, Phase 4). One set of pictures per language, with
 * USD prices (assets/site/shots/<lang>/usd/, captured by scripts/landing-shots/site.shot.ts; global pricing brief of
 * 12 Dec 2026, A1.5: there is no AED set any more).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { esc } from './text.mjs';

const DIR = new URL('../../assets/site/shots/', import.meta.url);
const versions = new Map();

/**
 * A picture's address with a fingerprint of its content (`?v=`): the pictures keep their names and phones keep them
 * for a week (vercel.json), so a retaken picture needs a new address to be seen at once (the owner, 14 Dec 2026: a phone
 * still showed the old purple app).
 */
export function shotUrl(lang, file) {
  const path = `${lang}/usd/${file}`;
  if (!versions.has(path)) versions.set(path, createHash('sha256').update(readFileSync(new URL(path, DIR))).digest('hex').slice(0, 10));
  return `/site/img/shots/${path}?v=${versions.get(path)}`;
}

/** A screen's files: 360 and 600 wide; the queue card is one 640-wide crop. */
function files(lang, name) {
  const src = shotUrl(lang, `${name}.webp`);
  return { src, srcset: name === 'queue-card' ? '' : `${shotUrl(lang, `${name}-360.webp`)} 360w, ${src} 600w` };
}

/** "gents-queue" → the words describing that screen. */
const alt = (c, name) => esc(c.t(`auth.landing.alt.${name.replace(/-(\w)/g, (_, x) => x.toUpperCase())}`));

/**
 * A screen's picture. `load`: true = lazy (below the first screen), false = at once, 'first' = at once and before
 * the rest (the largest picture on the first screen).
 */
export function shot(c, name, { load = true, sizes = '', w = 600, h = 1298, cls = '' } = {}) {
  const f = files(c.lang, name);
  const attrs = [cls ? ` class="${cls}"` : '', ` src="${f.src}"`, f.srcset ? ` srcset="${f.srcset}" sizes="${sizes}"` : ''].join('');
  const how = load === true ? ' loading="lazy" decoding="async"' : load === 'first' ? ' fetchpriority="high"' : '';
  return `<img${attrs} width="${w}" height="${h}" alt="${alt(c, name)}"${how}>`;
}

/** A real app screen in a phone frame (parts.tsx PhoneShot); `w` in px, `tilt` in degrees. */
export const phone = (c, name, w, tilt = 0, load = true, cls = '', sizes = `${w}px`) =>
  `<div class="phone ${cls}" style="--w:${w}px;--tilt:${tilt}deg">${shot(c, name, { load, sizes })}</div>`;

const TOUR = ['ladies-queue', 'ladies-sale', 'ladies-closing'];

/**
 * "See how it works": three steps of a day (take a walk-in, make a sale, close the day) in a dialog, from the same
 * pictures. client.js opens it; without the script the link goes to the features. Keyboard: arrows, Tab, Esc.
 */
export function tour(c, button) {
  const t = c.t;
  const steps = TOUR.map(
    (name, i) => `<li class="tour-step" data-step="${i}"${i ? ' hidden' : ''}>
<div class="phone" style="--w:220px">${shot(c, name, { sizes: '220px' })}</div>
<div class="tour-text"><p class="tour-n">${esc(t('auth.landing.tour.stepOf', { n: i + 1, total: TOUR.length }))}</p><h3 class="t-h3">${esc(t(`auth.landing.tour.step${i + 1}`))}</h3><p class="muted">${esc(t(`auth.landing.tour.step${i + 1}Body`))}</p></div></li>`,
  ).join('');
  return `<dialog class="tour" id="tour" aria-labelledby="tour-title">
<div class="tour-head"><h2 class="t-h4" id="tour-title">${esc(t('auth.landing.tour.title'))}</h2><button type="button" class="tour-x" data-tour-close aria-label="${esc(t('common.close'))}">${c.icon('x', { size: 20 })}</button></div>
<ol class="tour-steps">${steps}</ol>
<div class="tour-nav"><button type="button" class="btn btn-outline btn-sm" data-tour-back>${esc(t('common.back'))}</button><span class="tour-dots" aria-hidden="true">${TOUR.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span><button type="button" class="btn btn-teal btn-sm" data-tour-next>${esc(t('auth.landing.tour.next'))}</button>${button(c, { label: c.startLabel, href: '#types', cls: 'btn-sm', attrs: ' data-start="tour" hidden' })}</div>
</dialog>`;
}
