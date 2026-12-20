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
  return { text, word };
}
