/** The website downloads one language's not-yet texts, only when a reader opens help in it (owner, 21 Dec). */
import type { HelpLanguage } from '../model';
import type { NotYetTexts } from '../notYet';

const LOADERS: Record<Exclude<HelpLanguage, 'en'>, () => Promise<NotYetTexts>> = {
  ar: () => import('./ar').then((m) => m.AR_NOT_YET),
  hi: () => import('./hi').then((m) => m.HI_NOT_YET),
  ur: () => import('./ur').then((m) => m.UR_NOT_YET),
  es: () => import('./es').then((m) => m.ES_NOT_YET),
  fr: () => import('./fr').then((m) => m.FR_NOT_YET),
  pt: () => import('./pt').then((m) => m.PT_NOT_YET),
};

export function loadNotYetTexts(lang: Exclude<HelpLanguage, 'en'>): Promise<NotYetTexts> {
  return LOADERS[lang]();
}
