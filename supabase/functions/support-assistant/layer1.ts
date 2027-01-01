// Layer 1 of the help (Help A to Z, Part 4): answers without AI from saved answers, the articles and the "not yet"
// list, in the language the person writes in. Pure code with no imports at run time (the search is passed in), so the
// app's tests check it too (src/features/help/layer1.test.ts).
import type { HelpPack, PackLanguage } from './helpPack.ts';
import type { SearchDoc } from '../_shared/helpSearch.ts';

/** How far the best article must lead the next one to answer on its own: 3 gave 151 of the 252 test questions
 *  answered without AI and 1 wrong (2 gave 172 and 3 wrong; 4 gave 96 and none wrong). */
const MARGIN = 3;

export const LANGS = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;
export type Lang = (typeof LANGS)[number];
type Score = (docs: readonly SearchDoc[], query: string) => number[];
type Asked = (query: string) => string[][];

/** These whole words, also beside accented letters (\b would find the Portuguese "os" in the Spanish "tamaños"). */
const words = (list: string) => new RegExp(`(?<!\\p{L})(?:${list})(?!\\p{L})`, 'gu');
const LATIN_HINTS: Record<'en' | 'es' | 'fr' | 'pt', RegExp> = {
  en: words('how|what|why|where|can|the|my|do|does|is|to'),
  es: words('cómo|como|qué|por qué|dónde|puedo|el|la|los|mi|una?|del|para|con'),
  fr: words('comment|quoi|pourquoi|où|je|le|la|les|mon|ma|une?|des|pour|avec|est'),
  pt: words('como|que|por que|onde|posso|o|os|as|meu|minha|uma?|do|da|para|com|não'),
};

/** The language they wrote in: Hindi and Arabic or Urdu by their letters; Latin letters by small words, else the app's. */
export function languageOf(text: string, appLanguage?: string | null): Lang {
  const app = (LANGS as readonly string[]).includes(appLanguage ?? '')
    ? (appLanguage as Lang)
    : 'en';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0600-\u06FF]/.test(text))
    return /[ٹڈڑںےۓھہگچپژ]/.test(text) || app === 'ur' ? 'ur' : 'ar';
  const lower = text.toLowerCase();
  if (/\b(kaise|kya|kyun|kahan|kaha|karna|karein|kare|nahi|hai|ka|ki|ke|dekhe|kab)\b/.test(lower))
    return app === 'hi' ? 'hi' : app === 'ur' ? 'ur' : 'en';
  const hits = (Object.keys(LATIN_HINTS) as (keyof typeof LATIN_HINTS)[])
    .map((l) => ({ l, n: lower.match(LATIN_HINTS[l])?.length ?? 0 }))
    .sort((a, b) => b.n - a.n);
  if (hits[0]!.n === 0) return app;
  // A tie between the app's language and another: the app's language.
  const tied = hits.filter((h) => h.n === hits[0]!.n).map((h) => h.l as string);
  return tied.includes(app) ? app : (hits[0]!.l as Lang);
}

/** Phones, emails, card and customer numbers out of what goes to an AI or is saved (as the database's help_mask). */
export function mask(text: string): string {
  return text
    .replace(/[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\bC-?\d{3,}\b/gi, '[customer]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]')
    .trim();
}

export interface Saved {
  id: string;
  body: string;
  language: string;
  article_id: string | null;
  phrases: string[];
}

export type Found =
  | { layer: 'saved'; saved: Saved }
  | { layer: 'article'; index: number }
  | { layer: 'question'; index: number; at: number }
  | { layer: 'not_yet'; index: number }
  | { layer: null; top: number[]; best: number };

/** Documents for the search: the reader's language and English together. */
function docs(pack: HelpPack, lang: Lang, kind: 'articles' | 'notYet'): SearchDoc[] {
  const here = pack.langs[lang]!;
  const en = pack.langs.en!;
  if (kind === 'notYet')
    return here.notYet.map((n, i) => ({
      strong: [n.t, ...n.w, en.notYet[i]!.t, ...en.notYet[i]!.w].join(' '),
      weak: [n.a, en.notYet[i]!.a].join(' '),
    }));
  return here.articles.map((a, i) => ({
    strong: [a.t, ...a.w, en.articles[i]!.t, ...en.articles[i]!.w].join(' '),
    weak: [a.s, ...a.st, en.articles[i]!.s, ...en.articles[i]!.st].join(' '),
  }));
}

/** A saved answer whose question words are all in theirs (in their language). */
function savedFor(
  saved: readonly Saved[],
  question: string,
  lang: Lang,
  asked: Asked,
): Saved | null {
  const theirs = new Set(asked(question).flat());
  let best: { s: Saved; n: number } | null = null;
  for (const s of saved) {
    if (s.language !== lang) continue;
    for (const p of s.phrases) {
      const words = asked(p);
      if (
        words.length &&
        words.every((forms) => forms.some((w) => theirs.has(w))) &&
        (!best || words.length > best.n)
      )
        best = { s, n: words.length };
    }
  }
  return best?.s ?? null;
}

/**
 * The one article whose title or search phrase says exactly what they asked ("sell a package"): the same meaningful
 * words, no more and no fewer. Two words at least, and never when two articles share the phrase.
 */
function phraseFor(pack: HelpPack, lang: Lang, question: string, asked: Asked): number | null {
  const theirs = asked(question);
  if (theirs.length < 2) return null;
  const same = (phrase: string) => {
    const words = asked(phrase);
    const holds = (a: string[][], b: string[][]) =>
      a.every((forms) => b.some((other) => forms.some((w) => other.includes(w))));
    return words.length === theirs.length && holds(words, theirs) && holds(theirs, words);
  };
  const hits = pack.langs[lang]!.articles.flatMap((a, i) => {
    const en = pack.langs.en!.articles[i]!;
    return [a.t, ...a.w, en.t, ...en.w].some(same) ? [i] : [];
  });
  return hits.length === 1 ? hits[0]! : null;
}

/**
 * The one common question ("Does my plan renew by itself?") that asks exactly what they asked: the same meaningful
 * words, no more and no fewer. Three words at least ("count my stock" is for the article), and never when two
 * questions share them.
 */
function questionFor(
  pack: HelpPack,
  lang: Lang,
  question: string,
  asked: Asked,
): { index: number; at: number } | null {
  const theirs = asked(question);
  if (theirs.length < 3) return null;
  const holds = (a: string[][], b: string[][]) =>
    a.every((forms) => b.some((other) => forms.some((w) => other.includes(w))));
  const same = (words: string[][]) =>
    words.length === theirs.length && holds(words, theirs) && holds(theirs, words);
  const hits = commonQuestions(pack, lang, asked).filter((c) => c.asked.some(same));
  return hits.length === 1 ? { index: hits[0]!.index, at: hits[0]!.at } : null;
}

interface Common {
  index: number;
  at: number;
  /** What it asks, in the reader's language and in English. */
  asked: string[][][];
  doc: SearchDoc;
}
const COMMON = new WeakMap<HelpPack, Partial<Record<Lang, Common[]>>>();

/** Every common question in a language, made ready once. */
function commonQuestions(pack: HelpPack, lang: Lang, asked: Asked): Common[] {
  const kept = COMMON.get(pack) ?? {};
  COMMON.set(pack, kept);
  return (kept[lang] ??= pack.langs[lang]!.articles.flatMap((a, index) =>
    a.q.map(([q, answer], at) => {
      const en = pack.langs.en!.articles[index]!.q[at]!;
      return {
        index,
        at,
        asked: [asked(q), asked(en[0])],
        doc: { strong: `${q} ${en[0]}`, weak: `${answer} ${en[1]}` },
      };
    }),
  ));
}

/** How many common questions go to the AI with the articles: the free plan allows 8,000 tokens a minute in all. */
const QUESTIONS_FOR_AI = 3;

/**
 * For the AI: the articles, led by the one whose common question holds most of theirs (when the search by title missed
 * it), and the common questions of those articles nearest to what they asked, as text ('' when none is).
 */
export function questionsForAi(
  pack: HelpPack,
  lang: Lang,
  articles: readonly number[],
  question: string,
  score: Score,
  asked: Asked,
): { articles: number[]; text: string } {
  const all = commonQuestions(pack, lang, asked);
  const points = score(
    all.map((x) => x.doc),
    question,
  );
  const order = all.map((x, k) => ({ ...x, v: points[k]! })).sort((x, y) => y.v - x.v);
  const best = order[0];
  const leads = best && best.v >= 9 && best.v >= 1.8 * asked(question).length;
  const top = leads ? [...new Set([...articles, best.index])] : [...articles];
  if (top.length > 3) top.splice(2, 1);
  const text = order
    .filter((x) => x.v >= 3 && top.includes(x.index))
    .slice(0, QUESTIONS_FOR_AI)
    .map((x) => {
      const [q, a] = pack.langs[lang]!.articles[x.index]!.q[x.at]!;
      return `From article "${pack.articles[x.index]!.id}": ${q} ${a}`;
    })
    .join('\n');
  return { articles: top, text };
}

/** A common question as a chat answer: the question, its answer, and who can do it when their login can't. */
export function questionReply(
  pack: HelpPack,
  lang: Lang,
  found: { index: number; at: number },
  role: string | null,
): string {
  const L = pack.langs[lang]!;
  const roles = pack.articles[found.index]!.roles;
  const lines = [...L.articles[found.index]!.q[found.at]!];
  if (role && !roles.includes(role))
    lines.push('', L.notYou.replace('{{roles}}', roles.map((r) => L.roles[r] ?? r).join(', ')));
  return lines.join('\n');
}

/**
 * What answers the question without AI. An article answers on its own when it holds most of the question's words and
 * clearly more than the next one, or when the question is exactly one of its search phrases; otherwise the best articles go to the AI as its only source.
 */
export function findAnswer(
  pack: HelpPack,
  question: string,
  lang: Lang,
  saved: readonly Saved[],
  score: Score,
  asked: Asked,
): Found {
  const s = savedFor(saved, question, lang, asked);
  if (s) return { layer: 'saved', saved: s };
  const common = questionFor(pack, lang, question, asked);
  if (common) return { layer: 'question', ...common };
  const n = asked(question).length;
  const a = score(docs(pack, lang, 'articles'), question);
  const order = a.map((v, i) => ({ v, i })).sort((x, y) => y.v - x.v || x.i - y.i);
  const top = order[0]!;
  const second = order[1]?.v ?? 0;
  const ny = score(docs(pack, lang, 'notYet'), question)
    .map((v, i) => ({ v, i }))
    .sort((x, y) => y.v - x.v || x.i - y.i)[0];
  // A "not yet" answers when it holds most of the question's words and more than any article (an article wins a tie).
  if (ny && n > 0 && ny.v >= 3 && ny.v >= 2 * n && ny.v > top.v)
    return { layer: 'not_yet', index: ny.i };
  if (n > 0 && top.v >= 3 && top.v >= 2 * n && top.v >= second + MARGIN)
    return { layer: 'article', index: top.i };
  const phrase = phraseFor(pack, lang, question, asked);
  if (phrase !== null) return { layer: 'article', index: phrase };
  return {
    layer: null,
    top: order
      .filter((x) => x.v > 0)
      .slice(0, 3)
      .map((x) => x.i),
    best: top.v,
  };
}

/** An article as a chat answer: title, short answer, numbered steps, and who can do it when their login can't. */
export function articleReply(
  pack: HelpPack,
  lang: Lang,
  index: number,
  role: string | null,
  checks: readonly string[] = [],
): string {
  const L: PackLanguage = pack.langs[lang]!;
  const a = L.articles[index]!;
  const roles = pack.articles[index]!.roles;
  const lines = [a.t, a.s, '', ...a.st.map((s, i) => `${i + 1}. ${s}`)];
  if (role && !roles.includes(role)) {
    const who = roles.map((r) => L.roles[r] ?? r).join(', ');
    lines.push('', L.notYou.replace('{{roles}}', who));
  }
  // Part 5: what is not set up yet in their own salon (the article's failing setup checks, read only).
  const found = checks.map((c) => L.checks[c]).filter((t): t is string => !!t);
  if (found.length) lines.push('', `${L.inSalon}:`, ...found.map((t) => `• ${t}`));
  return lines.join('\n');
}

/** An article for the AI: only what it may use. */
export function articleForAi(pack: HelpPack, lang: Lang, index: number): string {
  const a = pack.langs[lang]!.articles[index]!;
  const who = pack.articles[index]!.roles.map((r) => pack.langs[lang]!.roles[r] ?? r).join(', ');
  return [
    `Article "${pack.articles[index]!.id}": ${a.t}`,
    `Who can do it: ${who}`,
    a.s,
    ...a.st.map((s, i) => `${i + 1}. ${s}`),
  ].join('\n');
}

/** A saved answer with their name and salon filled in. */
export function savedReply(s: Saved, name: string | null, salon: string | null): string {
  return s.body
    .replace(/\{name\}/g, name ?? '')
    .replace(/\{salon\}/g, salon ?? '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** A General Tip, labelled, with the check line for tax, legal and health tips. */
export function tipReply(pack: HelpPack, lang: Lang, text: string, topic: string): string {
  const [label, check] = pack.langs[lang]!.tip;
  const body = `${label}: ${text.trim()}`;
  return ['tax', 'legal', 'health'].includes(topic) && check ? `${body}\n\n${check}` : body;
}
