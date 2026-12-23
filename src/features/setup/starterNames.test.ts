import { CATEGORIES, ITEMS, ROOMS, SERVICES, STARTER_LANGS, starterNamesFor, type StarterNames } from './starterNames';

/** The database's own limits (20260925000003_catalogue.sql): categories up to 40 letters, the rest up to 60. */
const KINDS: [string, StarterNames, number][] = [
  ['category', CATEGORIES, 40],
  ['item', ITEMS, 60],
  ['service', SERVICES, 60],
  ['room', ROOMS, 60],
];

describe('starter names in the owner\'s language (Batch 2, item 8)', () => {
  it.each(STARTER_LANGS)('%s: every name fits, and no two of a kind are the same (the database refuses doubles)', (lang) => {
    const sent = starterNamesFor(lang)!;
    for (const [kind, table, max] of KINDS) {
      const names = Object.values(sent[kind as keyof typeof sent]);
      expect(names).toHaveLength(Object.keys(table).length);
      for (const name of names) {
        expect(name.trim()).toBe(name);
        expect(name.length).toBeGreaterThan(0);
        expect(name.length).toBeLessThanOrEqual(max);
      }
      expect(new Set(names.map((n) => n.toLocaleLowerCase(lang))).size).toBe(names.length);
    }
  });

  it('sends nothing for English: the database keeps its English names', () => {
    expect(starterNamesFor('en')).toBeUndefined();
  });

  it('covers every starter name the database writes', () => {
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../../../supabase/migrations/20261213000154_capital_letters.sql'), 'utf8') as string;
    const body = sql.slice(sql.indexOf('seed_mode_catalogue'), sql.indexOf('$function$;'));
    const english = (re: RegExp) => [...body.matchAll(re)].map((m) => m[1]!.replace("''", "'"));
    const categories = english(/\["((?:[^"]|'')+)","(?:scissors|brush|palette|face|massage|hand|sparkles|feather|flower|gem)"\]/g);
    const items = english(/\["((?:[^"]|'')+)","(?:pcs|ml|g|pairs)"\]/g);
    const services = english(/\[\s*"((?:[^"]|'')+)","[^"]+",\d+,\d+,/g);
    // Gents, unisex, wellness and ladies: 5 + 5 + 5 + 8 categories, 9 + 8 + 9 + 12 items, 7 + 7 + 9 + 12 services.
    expect([categories.length, items.length, services.length]).toEqual([23, 38, 35]);
    for (const name of categories) expect(CATEGORIES).toHaveProperty([name]);
    for (const name of items) expect(ITEMS).toHaveProperty([name]);
    for (const name of services) expect(SERVICES).toHaveProperty([name]);
    for (const name of ['Spa room 1', 'Spa room 2', 'Treatment room 1', 'Treatment room 2']) expect(ROOMS).toHaveProperty([name]);
  });

  it('covers the pet grooming salon\'s starter names (Release 6)', () => {
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../../../supabase/migrations/20261227000201_pets.sql'), 'utf8') as string;
    const names = [...sql.matchAll(/when 'pets' then '(\[[\s\S]*?\])'\n/g)].map((m) => (JSON.parse(m[1]!) as [string][]).map((row) => row[0]));
    expect(names.map((n) => n.length)).toEqual([3, 5, 5]);
    for (const [i, table] of [CATEGORIES, ITEMS, SERVICES].entries()) for (const name of names[i]!) expect(table).toHaveProperty([name]);
  });
});
