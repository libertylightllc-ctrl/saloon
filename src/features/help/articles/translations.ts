/** The help articles in the app's other 6 languages (Help A to Z, Part 3), by language and article id. */
import type { HelpLanguage, HelpTexts } from '../model';
import { AR_TEXTS } from './ar';
import { HI_TEXTS } from './hi';
import { UR_TEXTS } from './ur';
import { ES_TEXTS } from './es';
import { FR_TEXTS } from './fr';
import { PT_TEXTS } from './pt';

export const HELP_TRANSLATIONS: Readonly<Record<Exclude<HelpLanguage, 'en'>, HelpTexts>> = {
  ar: AR_TEXTS,
  hi: HI_TEXTS,
  ur: UR_TEXTS,
  es: ES_TEXTS,
  fr: FR_TEXTS,
  pt: PT_TEXTS,
};
