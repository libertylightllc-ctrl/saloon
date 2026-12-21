/**
 * The help articles in the app's other 6 languages (Help A to Z, Part 3), for the phone apps: all inside the app.
 * The website uses translations.web.ts, which downloads only the reader's language.
 */
import type { HelpLanguage, HelpTexts } from '../model';
import { AR_TEXTS } from './ar';
import { ES_TEXTS } from './es';
import { FR_TEXTS } from './fr';
import { HI_TEXTS } from './hi';
import { PT_TEXTS } from './pt';
import { UR_TEXTS } from './ur';

export type OtherHelpLanguage = Exclude<HelpLanguage, 'en'>;

export const HELP_TRANSLATIONS: Readonly<Record<OtherHelpLanguage, HelpTexts>> = {
  ar: AR_TEXTS,
  hi: HI_TEXTS,
  ur: UR_TEXTS,
  es: ES_TEXTS,
  fr: FR_TEXTS,
  pt: PT_TEXTS,
};

export async function loadHelpTexts(lang: OtherHelpLanguage): Promise<HelpTexts> {
  return HELP_TRANSLATIONS[lang];
}
