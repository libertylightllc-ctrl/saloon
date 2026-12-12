/**
 * Each sitemap page's last change (website fixes of 12 Dec 2026, F1). Google ignores a <lastmod> that moves on every
 * build, so a page keeps the date it already has for as long as its content is the same: every build publishes each
 * page's fingerprint and date in /site/lastmod.json, and the next build reads that back from the live site. A page whose
 * fingerprint changed, or that the live site does not list (or when the live site cannot be read), gets today's date.
 *
 * The fingerprint is what a reader of the page gets: a home page's whole HTML (words, prices, pilot places, FAQ); for
 * /privacy, /terms and /contact, which the app draws, the English words they show and the settings they name.
 */
import { createHash } from 'node:crypto';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const fingerprint = (value) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex').slice(0, 16);

/** The words and settings a page the app draws is made of (src/features/legal/LegalScreen.tsx, support/ContactScreen.tsx). */
export function appPageContent(page, en, brand, site) {
  const { privacy, terms, ...shared } = en.legal ?? {};
  if (page === 'contact') return { meta: en.meta?.contact, support: en.support, email: brand.supportEmail };
  return { meta: en.meta?.[page], words: page === 'privacy' ? privacy : terms, shared, brand, operator: site.operatorName };
}

/** The previous build's dates as the live site serves them; {} when they cannot be read. */
export async function liveDates(website) {
  try {
    const response = await fetch(`${website}/site/lastmod.json`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    return json && typeof json === 'object' ? json : {};
  } catch (error) {
    console.warn(`Website: no earlier sitemap dates from ${website} (${error.message}); every page gets today's date.`);
    return {};
  }
}

/** { path: { print, lastmod } }: the earlier date where the fingerprint is unchanged, else `today`. */
export function datesFor(prints, before, today) {
  return Object.fromEntries(
    Object.entries(prints).map(([path, print]) => {
      const old = before?.[path];
      const keep = old && old.print === print && DATE.test(old.lastmod ?? '') && old.lastmod <= today;
      return [path, { print, lastmod: keep ? old.lastmod : today }];
    }),
  );
}
