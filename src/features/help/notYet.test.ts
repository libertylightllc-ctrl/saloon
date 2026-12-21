/**
 * Things Saloqo doesn't have yet (Help A to Z, Part 4): every item is there in the app's 7 languages, naming the same
 * app words ([[keys]]) as the English, with at least 5 search words, each of which finds that item first.
 */
import en from '@/locales/en.json';

import { HELP_LANGUAGES, wordKeys } from './model';
import { notYetItem } from './notYet';
import { ALL_NOT_YET as NOT_YET } from './notYetTexts/all';
import { scoreNotYet } from './notYetSearch';

const word = (key: string) =>
  String(key.split('.').reduce<unknown>((d, k) => (d as Record<string, unknown>)[k], en));
const keys = (s: string) => wordKeys(s).sort().join(' ');
const LATIN = /[A-Za-z]{4,}/g;
/** Names that stay in Latin letters in Arabic, Hindi and Urdu text. */
const ALLOWED_LATIN = new Set(
  'saloqo whatsapp google apple wallet play quickbooks xero instagram'.split(' '),
);

describe.each(HELP_LANGUAGES)('not-yet answers in %s', (lang) => {
  it.each(NOT_YET.map((n) => [n.id, n] as const))('%s', (_id, n) => {
    const t = n.text[lang];
    expect(t).toBeDefined();
    if (!t) return;
    expect(t.title.trim()).not.toBe('');
    expect(t.answer.trim()).not.toBe('');
    expect(keys(t.title)).toBe(keys(n.text.en.title));
    expect(keys(t.answer)).toBe(keys(n.text.en.answer));
    expect(t.searchWords.length).toBeGreaterThanOrEqual(5);
    if (lang === 'ar' || lang === 'ur' || lang === 'hi') {
      const latin = (
        `${t.title} ${t.answer}`.replace(/\[\[[^\]]+\]\]/g, '').match(LATIN) ?? []
      ).filter((w) => !ALLOWED_LATIN.has(w.toLowerCase()));
      expect(latin).toEqual([]);
    }
    // Each of its search words finds it first among the not-yet items (on a tie, the earlier item comes first).
    const at = NOT_YET.indexOf(n);
    for (const q of t.searchWords) {
      const scores = scoreNotYet(q, lang, word, NOT_YET);
      const mine = scores[at]!;
      const beaten = NOT_YET.filter(
        (_o, i) => i !== at && (scores[i]! > mine || (scores[i] === mine && i < at)),
      ).map((o) => o.id);
      expect([q, mine > 0, beaten]).toEqual([q, true, []]);
    }
  });
});

it('finds the item a chat answer names, with - for _', () => {
  expect(notYetItem('sms-reminders')?.id).toBe('sms_reminders');
  expect(notYetItem('dark_mode')?.id).toBe('dark_mode');
  expect(notYetItem('nothing-here')).toBeUndefined();
});
