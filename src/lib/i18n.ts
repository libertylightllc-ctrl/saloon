import './pluralRules'; // the phone apps need a fuller Intl.PluralRules; browsers have it
import { createInstance, type FormatterModule } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en.json';
import { setClockLanguage } from '@/lib/clock';
import { loadWords } from '@/lib/locales';
import { taxWordKey } from '@/features/tax/kinds';

/** Native names are shown untranslated so people can always find their own language. */
export const LANGUAGES = [
  { code: 'en', nativeName: 'English', rtl: false },
  { code: 'ar', nativeName: 'العربية', rtl: true },
  { code: 'hi', nativeName: 'हिन्दी', rtl: false },
  { code: 'ur', nativeName: 'اردو', rtl: true },
  // Europe and the Americas (owner, 2026-10-05; Russian dropped 2026-10-06).
  { code: 'es', nativeName: 'Español', rtl: false },
  { code: 'fr', nativeName: 'Français', rtl: false },
  { code: 'pt', nativeName: 'Português', rtl: false },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: Language = 'en';

/** The app's single i18next instance (also registered with react-i18next on init). */
export const i18n = createInstance();

/** English is always there (every other language falls back to it); the others come from locales(.web).ts. */
async function wordsOf(language: Language): Promise<typeof en> {
  return language === 'en' ? en : loadWords(language);
}

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((l) => l.code === value);
}

export function isRtlLanguage(language: Language): boolean {
  return LANGUAGES.find((l) => l.code === language)?.rtl ?? false;
}

const FIRST_STRONG_ISOLATE = '\u2068';
const POP_DIRECTIONAL_ISOLATE = '\u2069';

/**
 * In Arabic and Urdu, wrap each inserted value (names, amounts, "#1043", stock lists) in a
 * Unicode isolate so Latin text and numbers keep their own direction inside the RTL sentence.
 * Without it "(Neck strips 1, …)" and "#1043" come out scrambled.
 */
export function isolateForRtl<T>(value: T, language?: string): T | string {
  if (value === undefined || value === null || typeof value === 'object') return value;
  if (!isLanguage(language) || !isRtlLanguage(language)) return value;
  return `${FIRST_STRONG_ISOLATE}${String(value)}${POP_DIRECTIONAL_ISOLATE}`;
}

/** Replaces i18next's built-in formatter (we use no named formats) to isolate RTL values. */
const rtlIsolation: FormatterModule = {
  type: 'formatter',
  init: () => {},
  // Non-string values (undefined = missing variable) pass through untouched.
  format: (value, _format, lng) => isolateForRtl(value, lng) as string,
  add: () => {},
  addCached: () => {},
};

/**
 * The branch's tax in any text: {{tax}} (VAT, GST, Sales tax), {{taxId}} (TRN, EIN, GST number) and {{rate}} ("5%").
 * The usual kinds (VAT, GST, Sales tax, Service tax) and TRN show in the reader's language; any other name the owner
 * chose shows as written.
 */
const taxTerms = { name: 'VAT', idLabel: 'TRN', rate: '5%' };
const termVariables: Record<string, string> = { tax: 'VAT', taxId: 'TRN', rate: '5%' };

function refreshTermVariables() {
  termVariables.tax = taxDisplayName(taxTerms.name);
  termVariables.taxId = taxTerms.idLabel === 'TRN' ? i18n.t('tax.trn') : taxTerms.idLabel;
  termVariables.rate = taxTerms.rate;
}

/** A tax name in the reader's language when it is one of the usual kinds, else as the owner wrote it. */
export function taxDisplayName(name: string): string {
  const kind = taxWordKey(name);
  return kind ? i18n.t(`tax.kinds.${kind}`) : name;
}

/** Returns whether anything changed (the caller then tells the screens to redraw, see redrawTexts). */
export function setTaxTerms(next: { name: string; idLabel: string; rate: string }): boolean {
  if (next.name === taxTerms.name && next.idLabel === taxTerms.idLabel && next.rate === taxTerms.rate) return false;
  Object.assign(taxTerms, next);
  if (i18n.isInitialized) refreshTermVariables();
  return true;
}

/** Every translated text draws again (as on a language change). */
/** Makes a language's words ready without switching the app to it: for text written to someone in their language
 *  (the console's message to a salon owner), with i18n.getFixedT(language). */
export async function loadLanguage(language: Language): Promise<void> {
  if (!i18n.hasResourceBundle(language, 'translation')) i18n.addResourceBundle(language, 'translation', await wordsOf(language));
}

export function redrawTexts() {
  if (i18n.isInitialized) void i18n.emit('languageChanged', i18n.language);
}

export async function initI18n(language: Language): Promise<typeof i18n> {
  const words = await wordsOf(language);
  if (i18n.isInitialized) {
    if (!i18n.hasResourceBundle(language, 'translation')) i18n.addResourceBundle(language, 'translation', words);
    await i18n.changeLanguage(language);
    return i18n;
  }
  await i18n
    .use(initReactI18next)
    .use(rtlIsolation)
    .init({
      resources: { en: { translation: en }, [language]: { translation: words } },
      lng: language,
      fallbackLng: DEFAULT_LANGUAGE,
      interpolation: {
        escapeValue: false, // React already escapes
        alwaysFormat: true, // run every value through rtlIsolation
        defaultVariables: termVariables,
      },
      returnNull: false,
    });
  refreshTermVariables();
  i18n.on('languageChanged', refreshTermVariables);
  // Times of day ("10:00 ص") follow the app language, as Home's dates do.
  setClockLanguage(i18n.language);
  i18n.on('languageChanged', setClockLanguage);
  return i18n;
}
