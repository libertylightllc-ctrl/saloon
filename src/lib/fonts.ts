/**
 * The app's fonts (premium redesign "Midnight & Mint", Part 4; made by scripts/app-fonts.py):
 *
 * - Inter for every screen's Latin text and every number (tabular figures, so money lines up);
 * - Noto Sans Devanagari for Hindi, behind Inter at the same weight, so a Hindi word in a bold or number line never
 *   shows empty boxes (owner's review, 13 Dec 2026);
 * - IBM Plex Sans Arabic for Arabic and Urdu, as before. Its Latin digits are all 600 units wide, so numbers on an
 *   Arabic or Urdu screen keep it.
 *
 * Custom fonts on React Native are picked by family name, not by fontWeight, so each weight is its own family. On the
 * web a family is a list (the browser takes each letter from the first font that has it); a phone takes one name and
 * finds missing letters in the system fonts itself. The app waits only for Inter and its language's script font; on
 * the web the other script fonts are declared for their letters alone, so a browser fetches one only when a screen
 * shows such a letter (a customer's name, the language list).
 */
import {
  IBMPlexSansArabic_300Light,
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { Asset } from 'expo-asset';
import * as Font from 'expo-font';
import { Platform } from 'react-native';

import type { FontWeightName } from '@/theme/tokens';

import { DEFAULT_LANGUAGE, i18n, isLanguage, isRtlLanguage, type Language } from './i18n';

const INTER = {
  Inter_300Light: require('../../assets/fonts/Inter_300Light.ttf'),
  Inter_400Regular: require('../../assets/fonts/Inter_400Regular.ttf'),
  Inter_500Medium: require('../../assets/fonts/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('../../assets/fonts/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('../../assets/fonts/Inter_700Bold.ttf'),
};
const DEVANAGARI = {
  NotoSansDevanagari_300Light: require('../../assets/fonts/NotoSansDevanagari_300Light.ttf'),
  NotoSansDevanagari_400Regular: require('../../assets/fonts/NotoSansDevanagari_400Regular.ttf'),
  NotoSansDevanagari_500Medium: require('../../assets/fonts/NotoSansDevanagari_500Medium.ttf'),
  NotoSansDevanagari_600SemiBold: require('../../assets/fonts/NotoSansDevanagari_600SemiBold.ttf'),
  NotoSansDevanagari_700Bold: require('../../assets/fonts/NotoSansDevanagari_700Bold.ttf'),
};
const ARABIC = {
  IBMPlexSansArabic_300Light,
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
};

const SUFFIX: Record<FontWeightName, string> = {
  light: '300Light',
  regular: '400Regular',
  medium: '500Medium',
  semibold: '600SemiBold',
  bold: '700Bold',
};

/** The letters each script font is declared for on the web (CSS unicode-range). */
const SCRIPT_RANGES = {
  devanagari: 'U+0900-097F,U+200C-200D,U+20A8,U+20B9,U+25CC',
  arabic: 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200F,U+FB50-FDFF,U+FE70-FEFC',
};

const inter = (w: FontWeightName) => `Inter_${SUFFIX[w]}`;
const devanagari = (w: FontWeightName) => `NotoSansDevanagari_${SUFFIX[w]}`;
const arabic = (w: FontWeightName) => `IBMPlexSansArabic_${SUFFIX[w]}`;

function currentLanguage(): Language {
  return isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

/** The family for a language's text at a weight: a list on the web, one name on a phone. */
export function fontFamily(language: Language, weight: FontWeightName = 'regular'): string {
  if (Platform.OS === 'web') {
    return isRtlLanguage(language)
      ? `${arabic(weight)}, ${inter(weight)}, ${devanagari(weight)}, sans-serif`
      : `${inter(weight)}, ${devanagari(weight)}, ${arabic(weight)}, sans-serif`;
  }
  if (isRtlLanguage(language)) return arabic(weight);
  return language === 'hi' ? devanagari(weight) : inter(weight);
}

/** Family for money and counts: fixed-width digits in every language, and the language's letters beside them. */
export function numericFontFamily(weight: FontWeightName = 'regular', language: Language = currentLanguage()): string {
  if (Platform.OS === 'web') return fontFamily(language, weight);
  return isRtlLanguage(language) ? arabic(weight) : inter(weight);
}

/** The fonts the app waits for: Inter, and the script font of the language. */
export function fontsFor(language: Language): Record<string, number> {
  if (language === 'hi') return { ...INTER, ...DEVANAGARI };
  return isRtlLanguage(language) ? { ...INTER, ...ARABIC } : INTER;
}

let declared = false;

/** Web: the script fonts for their letters alone, fetched only when a screen shows one of those letters. */
function declareScriptFonts() {
  if (declared || typeof document === 'undefined') return;
  declared = true;
  const sets: [Record<string, number>, string][] = [
    [DEVANAGARI, SCRIPT_RANGES.devanagari],
    [ARABIC, SCRIPT_RANGES.arabic],
  ];
  const css = sets
    .flatMap(([fonts, range]) =>
      Object.entries(fonts).map(
        ([name, file]) =>
          `@font-face{font-family:"${name}";src:url("${Asset.fromModule(file).uri}");font-display:swap;unicode-range:${range}}`,
      ),
    )
    .join('');
  const style = document.createElement('style');
  style.id = 'saloqo-script-fonts';
  style.textContent = css;
  document.head.appendChild(style);
}

/**
 * Loads the fonts a language needs before its screens draw. A font that fails to load falls back to the system font
 * rather than blocking the app.
 */
export async function loadFonts(language: Language): Promise<void> {
  if (Platform.OS === 'web') declareScriptFonts();
  try {
    await Font.loadAsync(fontsFor(language));
  } catch (error) {
    console.warn('Fonts did not load; using the system font.', error);
  }
}

/**
 * IBM Plex Sans Arabic and Noto Sans Devanagari need about 1.5× their size per line (Plex: ascent 1085 + descent 415
 * per 1000), more than the type scale gives Latin text. Arabic, Urdu and Hindi text get taller lines so marks above
 * and below letters are never clipped.
 */
export function lineHeightFor(language: Language, fontSize: number, lineHeight: number): number {
  if (isRtlLanguage(language)) return Math.max(lineHeight, Math.ceil(fontSize * 1.55));
  return language === 'hi' ? Math.max(lineHeight, Math.ceil(fontSize * 1.5)) : lineHeight;
}
