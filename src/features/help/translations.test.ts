/**
 * The help articles in the other 6 languages (Help A to Z, Part 3) say the same as the English: every article is
 * there, with the same number of steps and problems, naming the same app words ([[keys]]), in the language's own
 * words, with search words for the ways people ask.
 */
import { ALL_HELP_ARTICLES as HELP_ARTICLES } from './articles/all';
import { HELP_LANGUAGES, wordKeys, type HelpText } from './model';

const keys = (s: string) => wordKeys(s).sort().join(' ');
const LATIN = /[A-Za-z]{4,}/g;

describe.each(HELP_LANGUAGES.filter((l) => l !== 'en'))('help articles in %s', (lang) => {
  it.each(HELP_ARTICLES.map((a) => [a.id, a] as const))('%s', (_id, a) => {
    const t = a.text[lang] as HelpText | undefined;
    const en = a.text.en;
    expect(t).toBeDefined();
    if (!t) return;
    expect(t.title.trim()).not.toBe('');
    expect(t.short.trim()).not.toBe('');
    expect(keys(t.title)).toBe(keys(en.title));
    expect(keys(t.short)).toBe(keys(en.short));
    expect(t.steps.length).toBe(en.steps.length);
    t.steps.forEach((s, i) => expect([i + 1, keys(s)]).toEqual([i + 1, keys(en.steps[i]!)]));
    expect(t.problems?.length ?? 0).toBe(en.problems?.length ?? 0);
    t.problems?.forEach((p, i) => {
      expect(keys(p.q)).toBe(keys(en.problems![i]!.q));
      expect(keys(p.a)).toBe(keys(en.problems![i]!.a));
    });
    expect(t.searchWords?.length ?? 0).toBeGreaterThanOrEqual(5);
    const all = [
      t.title,
      t.short,
      ...t.steps,
      ...(t.problems ?? []).flatMap((p) => [p.q, p.a]),
    ].join(' ');
    expect(all).not.toMatch(/\{\{/);
    if (lang === 'ar' || lang === 'ur' || lang === 'hi') {
      // Written in the language's own script: Latin words only for names (Saloqo, WPS, Google, www.saloqo.com …).
      const latin = (all.replace(/\[\[[^\]]+\]\]/g, '').match(LATIN) ?? []).filter(
        (w) => !ALLOWED_LATIN.has(w.toLowerCase()),
      );
      expect(latin).toEqual([]);
    }
  });
});

/** Names and codes that stay in Latin letters in Arabic, Urdu and Hindi text. */
const ALLOWED_LATIN = new Set(
  (
    'saloqo www com google whatsapp wps iphone android safari chrome edge pdf csv qr vat gst pin otp ' +
    'excel creem visa mastercard apple instagram facebook tiktok gmail email sms wifi gstin ' +
    'starter advanced team lower prices ' +
    // Other apps, and their own words for a permission and a help page (Release 5).
    'fresha booksy xlsx can download clients export your client list ' +
    // A pet's vaccinations, by the names on its papers.
    'rabies dhpp bordetella fvrcp'
  ).split(' '),
);
