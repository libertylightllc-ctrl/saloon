// The part of the assistant's knowledge that gives it the app's own words in each language (owner's word list,
// 14 Dec 2026), so its answers name tabs, menus and buttons exactly as the app shows them. The words come from the
// app's translations through appWords.ts (generated: node scripts/assistant-words.mjs). Groq's free plan takes at most
// 8,000 tokens a minute, and all six lists made a request too big (14 Dec 2026), so an answer made there carries only
// the languages its conversation needs (wordLanguages).
import { APP_WORDS } from './appWords.ts';

const LANGUAGES: Record<string, string> = {
  ar: 'Arabic (العربية)',
  hi: 'Hindi (हिन्दी)',
  ur: 'Urdu (اردو)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  pt: 'Portuguese (Português, as written in Brazil)',
};

/** Where one English word stands for two things the app names differently. */
const ENGLISH: Record<string, string> = {
  'home.quick.walkIn': 'Walk-in (the button on Home)',
  'queue.badges.walk_in': 'Walk-in (a customer without a booking)',
  'more.rows.accounts': 'Accounting (the books)',
  'home.closeDay': 'Close Day (the button on Home)',
  'nav.short.cashClosing': 'Closing (the tab of the manager and the front desk)',
  'closing.confirm': 'the tick box "I confirm the count was done with the drawer closed to sales"',
};

/** Letters Urdu writes and Arabic does not (Arabic writes ي ك ه). */
const URDU = /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06CC\u06A9\u06AF\u06D2\u06D3]/;
const ARABIC_SCRIPT = /[\u0600-\u06FF]/;
const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * The languages whose words one conversation needs: the app's (or the website's) language, and the language of the
 * person's message when its letters show it (Arabic or Urdu, Hindi). English needs no list.
 */
export function wordLanguages(appLanguage: string | undefined, text: string): string[] {
  const found = new Set<string>();
  if (appLanguage && appLanguage in LANGUAGES) found.add(appLanguage);
  if (DEVANAGARI.test(text)) found.add('hi');
  else if (ARABIC_SCRIPT.test(text)) found.add(URDU.test(text) ? 'ur' : 'ar');
  return [...found];
}

/** The word lists, for every language or only the ones given. */
export function appWordsSection(languages: string[] = Object.keys(LANGUAGES)): string {
  const words = APP_WORDS as unknown as Record<string, Record<string, string>>;
  const ar = words.ar!;
  const lines = [
    "# The app's own words in each language",
    '',
    'When you answer in one of these languages, use exactly these words for the tabs, menus, buttons and ideas, in menu ' +
      'paths and in running text, and no other word for the same thing. In Arabic and Urdu, write menu paths with ← ' +
      `between the steps (for example ${ar['tabs.more']} ← ${ar['more.rows.settings']}). In Arabic, Clock In and Clock ` +
      `Out are ${ar['attendance.actions.in']} and ${ar['attendance.actions.out']}, never تسجيل الدخول or تسجيل الخروج ` +
      '(those mean signing in to and out of the app). In Hindi and Urdu, Clock Out is never छुट्टी or چھٹی (that ' +
      'means a day off).',
  ];
  for (const [language, name] of Object.entries(LANGUAGES)) {
    if (!languages.includes(language)) continue;
    const pairs = new Set<string>();
    for (const [key, english] of Object.entries(words.en!))
      pairs.add(`${ENGLISH[key] ?? english} = ${words[language]![key]}`);
    lines.push('', `## ${name}`, [...pairs].join('; '));
  }
  return lines.join('\n');
}
