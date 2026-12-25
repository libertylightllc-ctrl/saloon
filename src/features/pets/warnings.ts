/**
 * The usual warnings are saved as their key ("noDryer") and shown in the reader's language. Until 26 Dec 2026 they were
 * saved in the words of whoever tapped them, so those words, in any of the app's languages, still count as the same warning:
 * nothing saved is rewritten. A warning someone typed themselves is shown as typed.
 */
import { useTranslation } from 'react-i18next';

import { COMMON_WARNINGS } from './petRules';

export type WarningKey = (typeof COMMON_WARNINGS)[number];

/** What each was saved as before: "pets.warning.*" of every language on that day (warnings.test.ts compares them). */
export const SAVED_AS: Record<WarningKey, readonly string[]> = {
  bites: ['Bites', 'يعض', 'काटता है', 'کاٹتا ہے', 'Muerde', 'Mord', 'Morde'],
  nervous: ['Nervous', 'متوتر', 'घबराता है', 'گھبراتا ہے', 'Nervioso', 'Anxieux', 'Nervoso'],
  noDryer: ['Afraid of the dryer', 'يخاف من المجفف', 'ड्रायर से डरता है', 'ڈرائر سے ڈرتا ہے', 'Teme al secador', 'Peur du séchoir', 'Medo do secador'],
  elderly: ['Elderly', 'كبير في السن', 'बूढ़ा', 'بوڑھا', 'Edad avanzada', 'Âgé', 'Idoso'],
  skin: ['Sensitive skin', 'بشرة حساسة', 'संवेदनशील त्वचा', 'حساس جلد', 'Piel sensible', 'Peau sensible', 'Pele sensível'],
};

const KEY_OF = new Map(COMMON_WARNINGS.flatMap((key) => [[key as string, key] as const, ...SAVED_AS[key].map((text) => [text.toLowerCase(), key] as const)]));

/** The usual warning a saved text stands for, or null for the salon's own words. */
export const warningKey = (saved: string): WarningKey | null => KEY_OF.get(saved) ?? KEY_OF.get(saved.trim().toLowerCase()) ?? null;

/** As they are saved from now on: the usual ones as keys, each once. */
export const asKeys = (saved: readonly string[]): string[] => [...new Set(saved.map((w) => warningKey(w) ?? w))];

export function useWarningText() {
  const { t } = useTranslation();
  return (saved: string): string => {
    const key = warningKey(saved);
    return key ? t(`pets.warning.${key}`) : saved;
  };
}
