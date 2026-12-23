/**
 * Help articles (Help A to Z, owner's brief of 20 Dec 2026, Part 2): one article per task, for every screen and every
 * login type, answered with no AI. The one source of help text for the app, the help assistant and later the public
 * saloqo.com help pages.
 *
 * Steps name the app's own buttons, tabs and screens by their word key in double square brackets, e.g.
 * "Tap [[sale.checkout]]." The app shows the word in the reader's language, so a renamed button changes every article
 * at once, and a test fails when an article names a word the app no longer has.
 */
import type { LockedFeature } from '@/features/plan/api';
import type { Role } from '@/lib/permissions';

export const HELP_GROUPS = [
  'start',
  'staff',
  'services',
  'bookings',
  'sales',
  'customers',
  'prepaid',
  'money',
  'stock',
  'pay',
  'reports',
  'plan',
] as const;
export type HelpGroup = (typeof HELP_GROUPS)[number];

export interface HelpProblem {
  /** "Why can't I …?" in the reader's words. */
  q: string;
  a: string;
}

export interface HelpText {
  title: string;
  /** One or two sentences: the short answer shown first. */
  short: string;
  /** Numbered steps, with the app's words as [[word.key]]. */
  steps: readonly string[];
  /** Common problems ("Why can't I …?"). */
  problems?: readonly HelpProblem[];
  /** Words people search with that are not in the title (synonyms, other ways of saying it). */
  searchWords?: readonly string[];
}

export interface HelpArticle {
  id: string;
  group: HelpGroup;
  /** The part of Advanced and Team this task needs: the page says so to a salon on Starter. */
  feature?: LockedFeature;
  /** The login types that can do this task. Anyone else is told who can. */
  roles: readonly Role[];
  /** Take Me There: the app screen where the task starts (a path such as '/sale' or '/settings/packages'). */
  route?: string;
  /** Other screens whose "?" shows this article (patterns such as '/customers/[id]'); `route` counts too. */
  screens?: readonly string[];
  related?: readonly string[];
  /** The text: English, written here; the other languages are added from articles/<language>/ by article id. */
  text: { en: HelpText } & Partial<Record<Exclude<HelpLanguage, 'en'>, HelpText>>;
}

export const HELP_LANGUAGES = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;
export type HelpLanguage = (typeof HELP_LANGUAGES)[number];

/** A question someone asks, and the article that answers it (the test questions, Help A to Z, Part 3). */
export interface HelpQuestion {
  q: string;
  id: string;
}

/** One language's text of many articles, by article id. */
export type HelpTexts = Readonly<Record<string, HelpText>>;

/** The pieces of a step: plain text, and the app's own words (shown bold). */
export interface StepPart {
  text: string;
  word: boolean;
}

const WORD = /\[\[([A-Za-z0-9_.]+)\]\]/g;

/** The word keys a text names. */
export function wordKeys(text: string): string[] {
  return [...text.matchAll(WORD)].map((m) => m[1]!);
}

/** A word as the app shows it, without a filled-in part ("Save Sale · {{amount}}" → "Save Sale"). */
export function bareWord(word: string): string {
  return word
    .replace(/\s*\([^()]*\{\{[^}]+\}\}[^()]*\)/g, '')
    .replace(/\s*[·:]?\s*\{\{[^}]+\}\}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Splits a step into text and the app's words, in the reader's language. */
export function stepParts(text: string, word: (key: string) => string): StepPart[] {
  const parts: StepPart[] = [];
  let at = 0;
  for (const m of text.matchAll(WORD)) {
    if (m.index! > at) parts.push({ text: text.slice(at, m.index), word: false });
    parts.push({ text: bareWord(word(m[1]!)), word: true });
    at = m.index! + m[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), word: false });
  return parts;
}

/** A step as plain text (search, the help assistant). */
export function plainStep(text: string, word: (key: string) => string): string {
  return stepParts(text, word)
    .map((p) => p.text)
    .join('');
}
