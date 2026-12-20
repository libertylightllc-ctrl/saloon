/**
 * The card is shown in the salon's language, whatever the reader's phone is set to (H 29: "in the salon's language,
 * right to left in Arabic and Urdu"). Its words come from a copy of the app's i18n fixed to that language, so every
 * <Text> inside picks that language's font and direction, and the app's own language is left as it was.
 */
import type { i18n as I18n } from 'i18next';
import { useEffect, useState, type ReactNode } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { loadFonts } from '@/lib/fonts';
import { i18n, isLanguage, isRtlLanguage, loadLanguage, type Language } from '@/lib/i18n';

/** The language the card is drawn in: the salon's, or the reader's when the salon's isn't one the app speaks. */
export function cardLanguage(salon: string | null | undefined, reader: string): Language {
  if (isLanguage(salon)) return salon;
  return isLanguage(reader) ? reader : 'en';
}

/** A copy of the app's i18n set to `language` (its words loaded first). */
export async function cardI18n(language: Language): Promise<I18n> {
  await loadLanguage(language);
  return i18n.cloneInstance({ lng: language });
}

export function CardLanguage({
  language,
  children,
}: {
  language: string | null | undefined;
  children: ReactNode;
}) {
  const { i18n: reader } = useTranslation();
  const lang = cardLanguage(language, reader.language);
  const [instance, setInstance] = useState<I18n | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([cardI18n(lang), loadFonts(lang)]).then(([copy]) => {
      if (live) setInstance(copy);
    });
    return () => {
      live = false;
    };
  }, [lang]);
  if (!instance) return null;
  // `direction` lays rows out right to left inside the card even when the app around it is left to right.
  const dir = { direction: isRtlLanguage(lang) ? 'rtl' : 'ltr' } as ViewStyle;
  return (
    <I18nextProvider i18n={instance}>
      <View style={[styles.fill, dir]}>{children}</View>
    </I18nextProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
