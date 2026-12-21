/** Every article in all 7 languages at once, for the tests (the app loads one language at a time: useHelp). */
import type { HelpArticle } from '../model';
import { HELP_ARTICLES, withLanguage } from '.';
import { HELP_TRANSLATIONS, type OtherHelpLanguage } from './translations';

export const ALL_HELP_ARTICLES: readonly HelpArticle[] = (
  Object.entries(HELP_TRANSLATIONS) as [
    OtherHelpLanguage,
    (typeof HELP_TRANSLATIONS)[OtherHelpLanguage],
  ][]
).reduce<readonly HelpArticle[]>(
  (list, [lang, texts]) => withLanguage(list, lang, texts),
  HELP_ARTICLES,
);
