import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Text as RNText,
  type TextProps as RNTextProps,
  type TextStyle,
} from 'react-native';

import { fontFamily, lineHeightFor, numericFontFamily } from '@/lib/fonts';
import { DEFAULT_LANGUAGE, isLanguage, isRtlLanguage } from '@/lib/i18n';
import {
  tabularNums,
  typeScale,
  useTheme,
  type FontWeightName,
  type ThemeColors,
  type TypeVariant,
} from '@/theme';

import { lineDirection } from './textDirection';

type StringKeys<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T];
export type ColorToken = StringKeys<ThemeColors>;

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  color?: ColorToken;
  weight?: FontWeightName;
  align?: 'start' | 'center' | 'end';
  /** Tabular figures for money and counts. */
  tabular?: boolean;
  ref?: Ref<RNText>;
}

/**
 * Text aligned to the layout's start edge. Native swaps left/right in RTL; web understands
 * start/end directly. Without this, Latin text (brand, amounts) would hug the left in Arabic.
 */
const ALIGN: Record<NonNullable<TextProps['align']>, TextStyle['textAlign']> = {
  start: Platform.OS === 'web' ? ('start' as TextStyle['textAlign']) : 'left',
  center: 'center',
  end: Platform.OS === 'web' ? ('end' as TextStyle['textAlign']) : 'right',
};

export const START_ALIGN = ALIGN.start;

/** A left-to-right line on a right-to-left web screen still lines up with the screen: start is the right edge. */
const ALIGN_LTR_IN_RTL: Record<NonNullable<TextProps['align']>, TextStyle['textAlign']> = {
  start: 'right',
  center: 'center',
  end: 'left',
};

function useLanguage() {
  const { i18n } = useTranslation();
  return isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

export function useFontFamily() {
  const language = useLanguage();
  return (weight: FontWeightName) => fontFamily(language, weight);
}

export function Text({
  variant = 'body',
  color = 'text',
  weight,
  align = 'start',
  tabular,
  style,
  ...rest
}: TextProps) {
  const theme = useTheme();
  const language = useLanguage();
  const type = typeScale[variant];
  const w = weight ?? type.weight;
  // Web, Arabic and Urdu: the line's direction comes from the language, not from its first word (textDirection.ts).
  // Elsewhere the browser keeps deciding ("auto"), so an Arabic name on an English screen still reads right to left.
  const dir = Platform.OS === 'web' && isRtlLanguage(language) ? lineDirection(rest.children) : undefined;
  return (
    <RNText
      {...(dir ? ({ dir } as object) : null)}
      style={[
        {
          fontFamily: tabular ? numericFontFamily(w, language) : fontFamily(language, w),
          fontSize: type.fontSize,
          lineHeight: lineHeightFor(language, type.fontSize, type.lineHeight),
          color: theme.colors[color],
          textAlign: dir === 'ltr' ? ALIGN_LTR_IN_RTL[align] : ALIGN[align],
        },
        tabular && tabularNums,
        style,
      ]}
      {...rest}
    />
  );
}
