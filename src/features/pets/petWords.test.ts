/** A pet salon speaks of Pet Parents and pets, never of brides and hair colour, in all seven languages; others are as before. */
import { i18n, initI18n } from '@/lib/i18n';
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

type Words = { [k: string]: string | Words };
const flat = (o: Words, at = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v, `${at}${k}.`)));
const petKeys = (o: object) => flat(o as Words).filter(([k]) => /(?<!too_many)_pets(_|$)/.test(k));

beforeAll(() => initI18n('en'));

it('every pet wording exists in all seven languages', () => {
  const keys = petKeys(en).map(([k]) => k).sort();
  expect(keys.length).toBeGreaterThan(10);
  for (const l of [ar, es, fr, hi, pt, ur]) expect(petKeys(l).map(([k]) => k.replace(/_(zero|one|two|few|many|other)$/, '')).filter((k, i, a) => a.indexOf(k) === i).sort()).toEqual(
    keys.map((k) => k.replace(/_(zero|one|two|few|many|other)$/, '')).filter((k, i, a) => a.indexOf(k) === i).sort());
});

it('a pet salon says Pet Parent; a barbershop still says Customer', () => {
  const title = (mode: string) => (i18n.t as unknown as (key: string, o: { context: string }) => string)('customers.newTitle', { context: mode });
  expect([title('pets'), title('gents')]).toEqual(['New Pet Parent', 'New Customer']);
  for (const [key, words] of petKeys(en)) expect([key, /bride|patch|colour formula|customer|client/i.test(words)]).toEqual([key, false]);
});
