/**
 * The help assistant answers in the person's language with the app's own words (owner's word list, 14 Dec 2026), from
 * a copy of the app's translations. This fails while that copy is out of date: run node scripts/assistant-words.mjs.
 */
import { APP_WORDS } from '../../supabase/functions/support-assistant/appWords';

import ar from './ar.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import hi from './hi.json';
import pt from './pt.json';
import ur from './ur.json';

const LOCALES = { en, ar, es, fr, hi, pt, ur };
const get = (locale: object, key: string) =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], locale);

it.each(Object.entries(LOCALES))('the help assistant’s words in %s are the app’s own', (language, locale) => {
  const words: Record<string, string> = APP_WORDS[language as keyof typeof APP_WORDS];
  expect(Object.keys(words)).toEqual(Object.keys(APP_WORDS.en));
  for (const [key, word] of Object.entries(words)) expect([key, word]).toEqual([key, get(locale, key)]);
});

it('covers every row of the More menu', () => {
  // A salon type's own wording of a row ("myClients_pets") is that row again.
  for (const row of Object.keys(en.more.rows).filter((k) => !k.endsWith('_pets'))) expect(APP_WORDS.en).toHaveProperty([`more.rows.${row}`]);
});
