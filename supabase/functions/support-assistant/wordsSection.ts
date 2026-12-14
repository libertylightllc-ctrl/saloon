// The part of the assistant's knowledge that gives it the app's own words in each language (owner's word list,
// 14 Dec 2026), so its answers name tabs, menus and buttons exactly as the app shows them. The words come from the
// app's translations through appWords.ts (generated: node scripts/assistant-words.mjs).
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

export function appWordsSection(): string {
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
    const pairs = new Set<string>();
    for (const [key, english] of Object.entries(words.en!))
      pairs.add(`${ENGLISH[key] ?? english} = ${words[language]![key]}`);
    lines.push('', `## ${name}`, [...pairs].join('; '));
  }
  return lines.join('\n');
}
