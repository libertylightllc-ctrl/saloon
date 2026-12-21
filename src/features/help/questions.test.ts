/**
 * Layer 1 answers A to Z without AI (Help A to Z, Part 3): every test question, in each of the 7 languages, finds its
 * article among the first three the search shows.
 */
import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

import { ALL_HELP_ARTICLES as HELP_ARTICLES } from './articles/all';
import { searchArticles } from './find';
import { HELP_LANGUAGES, type HelpArticle, type HelpLanguage } from './model';
import { HELP_QUESTIONS } from './questions';

const LOCALES: Record<HelpLanguage, unknown> = { en, ar, hi, ur, es, fr, pt };
const ids = new Set(HELP_ARTICLES.map((a) => a.id));

it('has at least 200 test questions, about 30 in each language', () => {
  const counts = HELP_LANGUAGES.map((l) => HELP_QUESTIONS[l].length);
  expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(200);
  counts.forEach((n) => expect(n).toBeGreaterThanOrEqual(28));
});

describe.each(HELP_LANGUAGES)('test questions in %s', (lang) => {
  const word = (key: string) =>
    String(
      key.split('.').reduce<unknown>((d, k) => (d as Record<string, unknown>)?.[k], LOCALES[lang]),
    );
  const text = (a: HelpArticle) => a.text[lang] ?? a.text.en;
  const cases = HELP_QUESTIONS[lang].map((x) => [x.q, x.id] as const);
  if (!cases.length) it.todo('no questions yet');
  else
    it.each(cases)('%s → %s', (q, id) => {
      expect(ids.has(id)).toBe(true);
      const top = searchArticles(HELP_ARTICLES, q, text, word)
        .slice(0, 3)
        .map((a) => a.id);
      expect(top).toContain(id);
    });
});
