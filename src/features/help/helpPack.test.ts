/**
 * The help function (supabase/functions/support-assistant) answers from the same articles and "not yet" list as the
 * app, in plain text with the app's own words filled in, from a copy: helpPack.ts. This fails while that copy is out
 * of date; write it again with: UPDATE_HELP_PACK=1 npx --no jest src/features/help/helpPack.test.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import ar from '../../locales/ar.json';
import en from '../../locales/en.json';
import es from '../../locales/es.json';
import fr from '../../locales/fr.json';
import hi from '../../locales/hi.json';
import pt from '../../locales/pt.json';
import ur from '../../locales/ur.json';
import { ALL_HELP_ARTICLES } from './articles/all';
import { HELP_LANGUAGES, plainStep } from './model';
import { ALL_NOT_YET as NOT_YET } from './notYetTexts/all';

const LOCALES: Record<string, unknown> = { en, ar, hi, ur, es, fr, pt };
/** Common questions that name a country stay in the app only: the assistant names no other country (owner, 1 Jan 2027). */
const COUNTRY =
  /\b(UAE|Emirates|Dubai|Qatar|Saudi|Oman|Kuwait|Bahrain|India|Pakistan|Spain|France|Brazil|Portugal|Mexico|Canada|Australia|UK|US|USA|United States|United Kingdom|Europe)\b/;
/** The places of an article's questions the assistant gets, the same in every language. */
const kept = (a: (typeof ALL_HELP_ARTICLES)[number]) =>
  (a.text.en.problems ?? []).flatMap((p, i) => (COUNTRY.test(`${p.q} ${p.a}`) ? [] : [i]));
const FILE = join(__dirname, '../../../supabase/functions/support-assistant/helpPack.ts');

function build(): string {
  const langs = Object.fromEntries(
    HELP_LANGUAGES.map((lang) => {
      const get = (key: string) =>
        key
          .split('.')
          .reduce<unknown>(
            (o, p) => (o as Record<string, unknown> | undefined)?.[p],
            LOCALES[lang],
          );
      const word = (key: string) => String(get(key) ?? key);
      const plain = (s: string) => plainStep(s, word);
      const roles = get('roles') as Record<string, string>;
      return [
        lang,
        {
          roles,
          tip: [String(get('help.tip.label') ?? ''), String(get('help.tip.check') ?? '')],
          notYou: String(get('help.notYou')),
          // Part 5: the chat's "In Your Salon" lines (the setup checks that fail, migration 180).
          inSalon: String(get('help.inYourSalon')),
          checks: get('help.check') as Record<string, string>,
          articles: ALL_HELP_ARTICLES.map((a) => {
            const t = a.text[lang] ?? a.text.en;
            return {
              t: plain(t.title),
              // A salon on Starter hears that the task needs a bigger plan (22 Dec 2026).
              s: plain(t.short) + (a.feature ? ` ${String(get('help.partOf'))}` : ''),
              st: t.steps.map(plain),
              w: t.searchWords ?? [],
              q: kept(a).map((i): [string, string] => {
                const p = (t.problems ?? a.text.en.problems!)[i]!;
                return [plain(p.q), plain(p.a)];
              }),
            };
          }),
          notYet: NOT_YET.map((n) => {
            const t = n.text[lang] ?? n.text.en;
            return { t: plain(t.title), a: plain(t.answer), w: t.searchWords };
          }),
        },
      ];
    }),
  );
  const pack = {
    articles: ALL_HELP_ARTICLES.map((a) => ({ id: a.id, roles: a.roles })),
    notYet: NOT_YET.map((n) => n.id),
    langs,
  };
  return `// Written by src/features/help/helpPack.test.ts from the help articles, the "not yet" list and the app's words
// (Help A to Z, Parts 4 and 5). Do not edit: change the articles, then run UPDATE_HELP_PACK=1 npx --no jest src/features/help/helpPack.test.ts
export interface PackText { t: string; s: string; st: string[]; w: string[]; q: [string, string][] }
export interface PackNotYet { t: string; a: string; w: string[] }
export interface PackLanguage { roles: Record<string, string>; tip: [string, string]; notYou: string; inSalon: string; checks: Record<string, string>; articles: PackText[]; notYet: PackNotYet[] }
export interface HelpPack { articles: { id: string; roles: string[] }[]; notYet: string[]; langs: Record<string, PackLanguage> }
export const HELP_PACK: HelpPack = ${JSON.stringify(pack)};
`;
}

test('the help function has the articles and "not yet" answers as the app has them', () => {
  const now = build();
  if (process.env.UPDATE_HELP_PACK) writeFileSync(FILE, now);
  expect(existsSync(FILE) ? readFileSync(FILE, 'utf8') : '').toBe(now);
});
