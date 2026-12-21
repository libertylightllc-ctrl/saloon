/**
 * Finding a "not yet" answer (Help A to Z, Part 4) with the same word search as the articles: strong words are the
 * title and search words in the reader's language and English, weak words the answer. One shows above the articles
 * when it scores at least 3, at least twice the question's words that say something, and higher than the best
 * article (an article wins a tie).
 */
import { askedWords, scoreDocs } from '../../../supabase/functions/_shared/helpSearch';

import type { HelpArticle, HelpLanguage, HelpText } from './model';
import { plainStep } from './model';
import type { NotYet, NotYetText } from './notYet';

/** A not-yet item's text in the reader's language (English when it has none). */
export const notYetText = (n: NotYet, lang: HelpLanguage): NotYetText => n.text[lang] ?? n.text.en;

/** Each not-yet item's score for the question, in NOT_YET order. */
export function scoreNotYet(
  query: string,
  lang: HelpLanguage,
  word: (key: string) => string,
  items: readonly NotYet[],
): number[] {
  const docs = items.map((n) => {
    const texts = [...new Set([notYetText(n, lang), n.text.en])];
    return {
      strong: texts.flatMap((t) => [plainStep(t.title, word), ...t.searchWords]).join(' '),
      weak: texts.map((t) => plainStep(t.answer, word)).join(' '),
    };
  });
  return scoreDocs(docs, query);
}

/** The best article's score, counted the way the article search counts it. */
function bestArticleScore(
  articles: readonly HelpArticle[],
  query: string,
  text: (a: HelpArticle) => HelpText,
  word: (key: string) => string,
): number {
  const docs = articles.map((a) => {
    const texts = [...new Set([text(a), a.text.en])];
    return {
      strong: texts.flatMap((t) => [plainStep(t.title, word), ...(t.searchWords ?? [])]).join(' '),
      weak: texts.flatMap((t) => [t.short, ...t.steps.map((s) => plainStep(s, word))]).join(' '),
    };
  });
  return Math.max(0, ...scoreDocs(docs, query));
}

/** The not-yet item that answers the question, if one scores at least 3 and higher than every article. */
export function findNotYet(
  articles: readonly HelpArticle[],
  query: string,
  lang: HelpLanguage,
  text: (a: HelpArticle) => HelpText,
  word: (key: string) => string,
  items: readonly NotYet[],
): NotYet | undefined {
  if (!query.trim()) return undefined;
  const scores = scoreNotYet(query, lang, word, items);
  let best = -1;
  scores.forEach((s, i) => {
    if (best < 0 || s > scores[best]!) best = i;
  });
  const top = scores[best] ?? 0;
  // As in the help function (layer1.ts): it must hold most of the question's words, not just one of them.
  if (top < 3 || top < 2 * askedWords(query).length) return undefined;
  return top > bestArticleScore(articles, query, text, word) ? items[best] : undefined;
}
