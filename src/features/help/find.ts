/** Finding help without AI: the articles for a screen, and a word search in the reader's language and English that
 *  allows small spelling slips (Help A to Z, Part 3). */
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

/** Letters as people type them: no case or accents, Arabic and Urdu spellings of the same letter made one, no
 *  Arabic vowel marks. Hindi vowel signs stay (they are part of the word). */
const fold = (s: string) =>
  s
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىيئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ةہۀھ]/g, 'ه')
    .replace(/ۓ/g, 'ے');
const tokens = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 1);
/** A word and, for Arabic, the word without "the" (and "and the", "with the", "for the"): "الباقة" is found by "باقة". */
const variants = (w: string) => {
  const bare = w.replace(/^(?:وال|بال|فال|كال|کال|لل|ال)(?=.{3})/, '');
  return bare === w ? [w] : [w, bare];
};
const words = (s: string) => tokens(s).flatMap(variants);

/** Small words that say nothing about the task, in the app's 7 languages. */
const STOP = new Set(
  [
    'how do can the to my an in of for and is it what why where on with me we our your you there does',
    'cómo como que el la los las un una de del en mi mis por para con se es qué por qué puedo hago hacer',
    'comment que le la les un une de du des en mon ma mes pour avec est je puis faire pourquoi où',
    'o a os as um uma de do da dos das em na pra pro pros meu minha por para com é eu posso fazer porque onde',
    'كيف ما ماذا لماذا اين أين في من على الى إلى عن هل انا أنا لي مع هذا هذه',
    'کیسے کیا کیوں کہاں میں میرے میری کو کا کی کے سے پر ہے ہیں اور یہ وہ کریں کرتے کروں',
    'कैसे क्या क्यों कहाँ कहां में मेरे मेरी को का की के से पर है हैं और यह वह करें करूं करूँ मैं',
    'kaise kya kyun kahan mein mera meri ko ka ki ke se par hai hain aur karein karun',
  ]
    .join(' ')
    .split(' ')
    .flatMap(words),
);

/** Whether two words are the same but for one slip of the finger (two in long words). */
function near(a: string, b: string): boolean {
  if (a.length < 5 || b.length < 5) return false;
  const max = Math.min(a.length, b.length) >= 9 ? 2 : 1;
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      best = Math.min(best, row[j]!);
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length]! <= max;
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
  // Each word of the question counts once, whichever of its forms matches.
  const asked = [...new Set(tokens(query))]
    .map(variants)
    .filter((forms) => !forms.some((w) => STOP.has(w)));
  if (!asked.length) return [];
  const scored = articles.map((a, i) => {
    const texts = [...new Set([text(a), a.text.en])];
    const strong = new Set(
      words(texts.flatMap((t) => [plainStep(t.title, word), ...(t.searchWords ?? [])]).join(' ')),
    );
    const weak = new Set(
      words(texts.flatMap((t) => [t.short, ...t.steps.map((s) => plainStep(s, word))]).join(' ')),
    );
    const exact = (w: string, set: Set<string>) =>
      set.has(w) || (w.length > 3 && [...set].some((x) => x.startsWith(w)));
    const slip = (w: string, set: Set<string>) => [...set].some((x) => near(w, x));
    const points = (w: string) =>
      exact(w, strong) ? 3 : slip(w, strong) ? 2 : exact(w, weak) || slip(w, weak) ? 1 : 0;
    const s = asked.reduce((n, forms) => n + Math.max(...forms.map(points)), 0);
    return { a, s, i };
  });
  return scored
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.a);
}
