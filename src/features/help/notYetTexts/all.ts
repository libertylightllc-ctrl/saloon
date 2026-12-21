/** Every not-yet item in all 7 languages at once, for the tests and the help function's copy (helpPack). */
import type { HelpLanguage } from '../model';
import { NOT_YET, type NotYet, type NotYetTexts, withNotYetLanguage } from '../notYet';
import { NOT_YET_TRANSLATIONS } from './load';

export const ALL_NOT_YET: readonly NotYet[] = (
  Object.entries(NOT_YET_TRANSLATIONS) as [Exclude<HelpLanguage, 'en'>, NotYetTexts][]
).reduce<readonly NotYet[]>(
  (list, [lang, texts]) => withNotYetLanguage(list, lang, texts),
  NOT_YET,
);
