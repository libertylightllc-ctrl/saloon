/**
 * What a cash count is asked before it is sent (owner's choices of 25 Dec 2026): a drawer counted as empty is
 * confirmed, and a big difference is counted a second time and confirmed with its amount. The database keeps the same
 * rules (submit_cash_count, migration 224); asking here first saves a refused try. With the blind count the app does not
 * know the expected cash, so the database asks.
 */
import { errorCode } from '@/lib/errors';
import type { Minor } from '@/lib/money';

/** What is not a letter in any of the app's languages: the same signs as public.has_words. */
const NOT_LETTERS =
  /[\u0001-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u0600-\u061F\u0640\u064B-\u065F\u0660-\u066D\u06D4\u06DD\u06DE\u06F0-\u06F9\u0964-\u0970\u2000-\u2BFF\u3000-\u303F\uFE00-\uFE0F\uFF00-\uFF20\u{1F000}-\u{1FAFF}]/gu;

/** Written in words: three letters or more, in any script, and not one letter over and over. */
export function hasWords(text: string | null | undefined): boolean {
  const letters = [...(text ?? '').replace(NOT_LETTERS, '').toLowerCase()];
  return letters.length >= 3 && letters.some((l) => l !== letters[0]);
}

export type CountStep = 'empty' | 'again' | 'confirm';

export interface CountChecks {
  /** "Yes, it is empty." */
  empty: boolean;
  /** The second count, once it says the same as the count. */
  again: Minor | null;
  /** The difference the person confirmed. */
  difference: Minor | null;
  /** What the first count said, when a later one said something else. */
  first: Minor | null;
}

export const NO_CHECKS: CountChecks = { empty: false, again: null, difference: null, first: null };

export const isBig = (difference: Minor, bigFrom: Minor) => difference !== 0 && Math.abs(difference) >= bigFrom;

/** The next thing to ask before this count can be sent, or null when nothing is left to ask. */
export function nextStep(count: Minor, expected: Minor | null, bigFrom: Minor, checks: CountChecks): CountStep | null {
  if (expected === null) return null;
  if (count === 0 && expected > 0 && !checks.empty) return 'empty';
  const difference = count - expected;
  if (!isBig(difference, bigFrom)) return null;
  if (checks.again !== count) return 'again';
  return checks.difference === difference ? null : 'confirm';
}

/** The step the database asked for, from the error it answered with. */
export function stepFromError(error: unknown): CountStep | null {
  switch (errorCode(error)) {
    case 'empty_drawer_check':
      return 'empty';
    case 'count_again':
      return 'again';
    case 'confirm_difference':
      return 'confirm';
    default:
      return null;
  }
}

/**
 * After counting again. The same amount: the count stands. Another amount: that is now the count, the first one is
 * kept for the owner to see, and two counts in a row have to agree.
 */
export function countedAgain(count: Minor, second: Minor, checks: CountChecks): { count: Minor; checks: CountChecks } {
  if (second === count) return { count, checks: { ...checks, again: second } };
  return { count: second, checks: { ...NO_CHECKS, first: checks.first ?? count } };
}
