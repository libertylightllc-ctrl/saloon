/**
 * The website downloads one language's help articles, only when a reader opens help in it (owner, 21 Dec: the 6
 * languages together are about 212 KB, too much for slow phones). The phone apps use translations.ts.
 */
import type { HelpLanguage, HelpTexts } from '../model';

export type OtherHelpLanguage = Exclude<HelpLanguage, 'en'>;

const LOADERS: Record<OtherHelpLanguage, () => Promise<HelpTexts>> = {
  ar: () => import('./ar').then((m) => m.AR_TEXTS),
  hi: () => import('./hi').then((m) => m.HI_TEXTS),
  ur: () => import('./ur').then((m) => m.UR_TEXTS),
  es: () => import('./es').then((m) => m.ES_TEXTS),
  fr: () => import('./fr').then((m) => m.FR_TEXTS),
  pt: () => import('./pt').then((m) => m.PT_TEXTS),
};

export function loadHelpTexts(lang: OtherHelpLanguage): Promise<HelpTexts> {
  return LOADERS[lang]();
}
