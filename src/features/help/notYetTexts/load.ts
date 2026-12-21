/** The not-yet texts in the other 6 languages, for the phone apps: all inside the app (the website: load.web.ts). */
import type { HelpLanguage } from '../model';
import type { NotYetTexts } from '../notYet';
import { AR_NOT_YET } from './ar';
import { ES_NOT_YET } from './es';
import { FR_NOT_YET } from './fr';
import { HI_NOT_YET } from './hi';
import { PT_NOT_YET } from './pt';
import { UR_NOT_YET } from './ur';

export const NOT_YET_TRANSLATIONS: Readonly<Record<Exclude<HelpLanguage, 'en'>, NotYetTexts>> = {
  ar: AR_NOT_YET,
  hi: HI_NOT_YET,
  ur: UR_NOT_YET,
  es: ES_NOT_YET,
  fr: FR_NOT_YET,
  pt: PT_NOT_YET,
};

export async function loadNotYetTexts(lang: Exclude<HelpLanguage, 'en'>): Promise<NotYetTexts> {
  return NOT_YET_TRANSLATIONS[lang];
}
