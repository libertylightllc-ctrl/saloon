/** The help text in the reader's language (English until the word check adds the others). */
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type { HelpArticle, HelpText } from './model';

export function useHelpText() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.slice(0, 2) as keyof HelpArticle['text'];
  const text = useCallback((a: HelpArticle): HelpText => a.text[lang] ?? a.text.en, [lang]);
  // Article words are checked against every language file by a test, not by the type of t().
  const word = useCallback(
    (key: string): string => (t as unknown as (k: string) => string)(key),
    [t],
  );
  // An article not yet in an Arabic or Urdu reader's language is English: it reads left to right, with the app's
  // own words (in the reader's language) inside it.
  const rtl = i18n.dir(i18n.language) === 'rtl';
  const ltr = useCallback((a: HelpArticle) => rtl && !a.text[lang], [rtl, lang]);
  return { text, word, ltr };
}
