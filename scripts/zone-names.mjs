/**
 * Time zones as city names (Batch 2, item 11, approved 14 Dec 2026). Every time zone a phone can report, with its city
 * in the app's 7 languages, from Unicode CLDR (the list phones themselves use):
 *   - src/locales/<lang>.json: "zoneCities" (time zone → city, e.g. "America/New_York" → "نيويورك") and "zoneGmt"
 *     (how the language writes a time difference, e.g. "GMT{{offset}}");
 *   - src/lib/zoneList.json: the time zones in order and the older names some phones still report ("Asia/Calcutta").
 * It downloads CLDR's JSON, so it runs on GitHub's machines, not on a salon's or a developer's computer:
 *   node scripts/zone-names.mjs <cldr-json release tag, e.g. 47.0.0>
 * The values saved for a salon stay the codes ("Asia/Dubai"); only what people read changes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LANGS = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'];
const root = join(import.meta.dirname, '..');
const tag = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(tag ?? '')) throw new Error('usage: node scripts/zone-names.mjs <cldr-json tag, e.g. 47.0.0>');
const base = `https://raw.githubusercontent.com/unicode-org/cldr-json/${tag}/cldr-json`;

async function json(path) {
  const res = await fetch(`${base}/${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

// Every time zone CLDR knows, by its CLDR id (the first of its names) and the name IANA uses today.
const bcp = (await json('cldr-bcp47/bcp47/timezone.json')).keyword.u.tz;
const zones = []; // [iana, cldr]
const aliases = {};
for (const [key, z] of Object.entries(bcp)) {
  if (key.startsWith('_') || typeof z !== 'object' || !z._alias || z._deprecated === 'true') continue;
  const names = z._alias.split(' ');
  const cldr = names[0];
  const iana = z._iana ?? cldr;
  if (/^Etc\//.test(iana) || iana === 'Factory') continue;
  zones.push([iana, cldr]);
  for (const n of names) if (n !== iana && !/^(Etc|SystemV)\//.test(n) && n.includes('/')) aliases[n] = iana;
}
zones.push(['UTC', 'Etc/UTC']);
zones.sort((a, b) => a[0].localeCompare(b[0]));

const fromId = (id) => id.split('/').pop().replace(/_/g, ' ');
const at = (tree, id) => id.split('/').reduce((node, part) => node?.[part], tree);

const names = {};
for (const lang of LANGS) {
  const tz = (await json(`cldr-dates-full/main/${lang}/timeZoneNames.json`)).main[lang].dates.timeZoneNames;
  names[lang] = { tz, gmt: tz.gmtFormat, gmtZero: tz.gmtZeroFormat };
}

const missing = [];
for (const lang of LANGS) {
  const file = join(root, 'src', 'locales', `${lang}.json`);
  const words = JSON.parse(readFileSync(file, 'utf8'));
  const cities = {};
  for (const [iana, cldr] of zones) {
    if (iana === 'UTC') {
      cities[iana] = names[lang].gmtZero;
      continue;
    }
    const own = at(names[lang].tz.zone, cldr)?.exemplarCity;
    const english = at(names.en.tz.zone, cldr)?.exemplarCity;
    if (!own && lang !== 'en') missing.push(`${lang}:${iana}`);
    cities[iana] = own ?? english ?? fromId(cldr);
  }
  words.zoneCities = cities;
  // "GMT{0}" → "GMT{{offset}}" (i18next's placeholder).
  words.zoneGmt = names[lang].gmt.replace('{0}', '{{offset}}');
  writeFileSync(file, `${JSON.stringify(words, null, 2)}\n`);
}

writeFileSync(
  join(root, 'src', 'lib', 'zoneList.json'),
  `${JSON.stringify({ source: `Unicode CLDR ${tag}`, zones: zones.map(([iana]) => iana), aliases: Object.fromEntries(Object.entries(aliases).sort()) }, null, 1)}\n`,
);
console.log(`${zones.length} time zones, ${Object.keys(aliases).length} older names; English used where CLDR has no city: ${missing.length}`);
if (missing.length) console.log(missing.join(' '));
