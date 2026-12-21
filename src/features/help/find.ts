/** Finding help without AI: the articles for a screen, and a word search in the reader's language and English that
 *  allows small spelling slips (Help A to Z, Part 3). */
import type { Role } from '@/lib/permissions';

import type { HelpArticle, HelpText } from './model';
import { plainStep } from './model';
import { matchesScreen } from './routes';
import { scoreDocs } from '../../../supabase/functions/_shared/helpSearch';

/**
 * The articles behind a screen's "?": those that start on it first, then those that name it; articles the reader's
 * login can do come before the ones it can't.
 */
export function articlesForScreen(
  articles: readonly HelpArticle[],
  path: string,
  role: Role | null,
): HelpArticle[] {
  const score = (a: HelpArticle) => {
    const starts = a.route !== undefined && matchesScreen(a.route, path);
    const names = (a.screens ?? []).some((s) => matchesScreen(s, path));
    if (!starts && !names) return -1;
    return (starts ? 2 : 0) + (role && a.roles.includes(role) ? 1 : 0);
  };
  return articles
    .map((a, i) => ({ a, s: score(a), i }))
    .filter((x) => x.s >= 0)
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.a);
}

/**
 * Articles ranked by how many of the question's words they hold, in the reader's language and in English (title and
 * search words count most; a word with one slip counts a little less).
 */
export function searchArticles(
  articles: readonly HelpArticle[],
  query: string,
  text: (a: HelpArticle) => HelpText,
  word: (key: string) => string,
): HelpArticle[] {
  const docs = articles.map((a) => {
    const texts = [...new Set([text(a), a.text.en])];
    return {
      strong: texts.flatMap((t) => [plainStep(t.title, word), ...(t.searchWords ?? [])]).join(' '),
      weak: texts.flatMap((t) => [t.short, ...t.steps.map((s) => plainStep(s, word))]).join(' '),
    };
  });
  const scores = scoreDocs(docs, query);
  return articles
    .map((a, i) => ({ a, s: scores[i]!, i }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.a);
}
