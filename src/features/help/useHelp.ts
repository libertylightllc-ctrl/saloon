/** The help articles and their text in the reader's language, loading that language when it is first needed. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { HELP_ARTICLES, withLanguage } from './articles';
import { loadHelpTexts, type OtherHelpLanguage } from './articles/translations';
import { NOT_YET, type NotYet, type NotYetTexts, withNotYetLanguage } from './notYet';
import { loadNotYetTexts } from './notYetTexts/load';
import {
  HELP_LANGUAGES,
  type HelpArticle,
  type HelpLanguage,
  type HelpText,
  type HelpTexts,
} from './model';

const loaded: Partial<Record<OtherHelpLanguage, HelpTexts>> = {};
const loadedNotYet: Partial<Record<OtherHelpLanguage, NotYetTexts>> = {};

/** The reader's help language: one of the 7, English for any other. */
export function readerLanguage(language: string): HelpLanguage {
  const code = language.slice(0, 2);
  return (HELP_LANGUAGES as readonly string[]).includes(code) ? (code as HelpLanguage) : 'en';
}

/** Every article, with the reader's language added once it has loaded (English until then). */
export function useHelpArticles(): readonly HelpArticle[] {
  const { i18n } = useTranslation();
  const lang = readerLanguage(i18n.language);
  const [, setReady] = useState(0);
  useEffect(() => {
    if (lang === 'en' || loaded[lang]) return;
    let live = true;
    loadHelpTexts(lang).then(
      (texts) => {
        loaded[lang] = texts;
        if (live) setReady((n) => n + 1);
      },
      () => {}, // offline: the English text stays
    );
    return () => {
      live = false;
    };
  }, [lang]);
  const texts = lang === 'en' ? undefined : loaded[lang];
  return useMemo(
    () => (lang !== 'en' && texts ? withLanguage(HELP_ARTICLES, lang, texts) : HELP_ARTICLES),
    [lang, texts],
  );
}

/** The "not yet" list, with the reader's language added once it has loaded (English until then). */
export function useNotYet(): readonly NotYet[] {
  const { i18n } = useTranslation();
  const lang = readerLanguage(i18n.language);
  const [, setReady] = useState(0);
  useEffect(() => {
    if (lang === 'en' || loadedNotYet[lang]) return;
    let live = true;
    loadNotYetTexts(lang).then(
      (texts) => {
        loadedNotYet[lang] = texts;
        if (live) setReady((n) => n + 1);
      },
      () => {}, // offline: the English text stays
    );
    return () => {
      live = false;
    };
  }, [lang]);
  const texts = lang === 'en' ? undefined : loadedNotYet[lang];
  return useMemo(
    () => (lang !== 'en' && texts ? withNotYetLanguage(NOT_YET, lang, texts) : NOT_YET),
    [lang, texts],
  );
}

export function useHelpText() {
  const { t, i18n } = useTranslation();
  const lang = readerLanguage(i18n.language);
  const text = useCallback((a: HelpArticle): HelpText => a.text[lang] ?? a.text.en, [lang]);
  // Article words are checked against every language file by a test, not by the type of t().
  const word = useCallback(
    (key: string): string => (t as unknown as (k: string) => string)(key),
    [t],
  );
  // An article whose text is English for an Arabic or Urdu reader (still loading, or offline) reads left to right,
  // with the app's own words (in the reader's language) inside it.
  const rtl = i18n.dir(i18n.language) === 'rtl';
  const ltr = useCallback((a: HelpArticle) => rtl && !a.text[lang], [rtl, lang]);
  return { text, word, ltr, lang };
}
