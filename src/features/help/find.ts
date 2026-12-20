/** Finding help without AI: the articles for a screen, and a simple word search (Part 4 adds synonyms and spelling). */
import type { Role } from '@/lib/permissions';

import type { HelpArticle, HelpText } from './model';
import { plainStep } from './model';
import { matchesScreen } from './routes';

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

const fold = (s: string) =>
  s
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
const words = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1);
const STOP = new Set([
  'how',
  'do',
  'can',
  'the',
  'to',
  'my',
  'an',
  'in',
  'of',
  'for',
  'and',
  'is',
  'it',
  'what',
  'why',
  'where',
  'on',
  'with',
  'me',
  'we',
  'our',
  'your',
  'you',
  'there',
]);

/** Articles ranked by how many of the question's words they hold (title and search words count most). */
export function searchArticles(
  articles: readonly HelpArticle[],
  query: string,
  text: (a: HelpArticle) => HelpText,
  word: (key: string) => string,
): HelpArticle[] {
  const asked = [...new Set(words(query))].filter((w) => !STOP.has(w));
  if (!asked.length) return [];
  const scored = articles.map((a, i) => {
    const t = text(a);
    const strong = new Set(words([plainStep(t.title, word), ...(t.searchWords ?? [])].join(' ')));
    const weak = new Set(words([t.short, ...t.steps.map((s) => plainStep(s, word))].join(' ')));
    const hit = (w: string, set: Set<string>) =>
      [...set].some((x) => x === w || (w.length > 3 && x.startsWith(w)));
    const s = asked.reduce((n, w) => n + (hit(w, strong) ? 3 : hit(w, weak) ? 1 : 0), 0);
    return { a, s, i };
  });
  return scored
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.a);
}
