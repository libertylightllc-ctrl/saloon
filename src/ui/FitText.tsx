import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, type Text as RNText } from 'react-native';

import { typeScale } from '@/theme';

import { Text, type TextProps } from './Text';

/**
 * One line that shrinks to fit its width instead of being cut off — a big amount in a narrow card. Native shrinks by
 * itself (`adjustsFontSizeToFit`); the web measures the text at full size and sets a smaller font when it overflows.
 */
export function FitText({
  children,
  variant = 'body',
  minScale = 0.6,
  style,
  ...rest
}: Omit<TextProps, 'numberOfLines'> & {
  children: string;
  /** Never smaller than this share of the variant's size; past it the text is cut with "…" as before. */
  minScale?: number;
}) {
  const ref = useRef<RNText>(null);
  const base = typeScale[variant].fontSize;
  const [fontSize, setFontSize] = useState<number>();

  const fit = useCallback(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !el?.clientWidth) return;
    const current = fontSize ?? base;
    const { room, text } = widths(el);
    if (!text) return;
    // The size at which the text fills the box with a pixel to spare (text width grows in step with the font size).
    const best = Math.min(base, Math.max(base * minScale, Math.floor((current * (room - 1)) / text)));
    // Any overflow at all is cut with "…"; a box exactly as wide as its text (a card sized by its amount) is not.
    if (text > room + 0.01) {
      if (best < current) setFontSize(best);
    } else if (fontSize && best >= current + 1) {
      setFontSize(best >= base ? undefined : best); // a wider box: back up towards the full size
    }
  }, [base, fontSize, minScale]);
  useLayoutEffect(fit, [fit, children]);

  // A font that arrives after the first measure (a script font, a slow connection) changes the text's width but not
  // the box's, so no layout event comes: measure again when the browser says fonts finished loading.
  const latestFit = useRef(fit);
  useLayoutEffect(() => {
    latestFit.current = fit;
  }, [fit]);
  useEffect(() => {
    const fonts = Platform.OS === 'web' && typeof document !== 'undefined' ? document.fonts : undefined;
    if (!fonts) return;
    const refit = () => latestFit.current();
    fonts.addEventListener('loadingdone', refit);
    return () => fonts.removeEventListener('loadingdone', refit);
  }, []);

  return (
    <Text
      ref={ref}
      variant={variant}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={minScale}
      onLayout={fit}
      style={[style, fontSize ? { fontSize } : null]}
      {...rest}
    >
      {children}
    </Text>
  );
}

/**
 * The room inside the box and the text's own width, in exact (fractional) pixels. scrollWidth and clientWidth are
 * whole pixels: an amount less than a pixel too wide is still cut with "…" by the browser, but they round the
 * difference away. That cut Arabic and Urdu amounts ("USD 1,740.…") whose font is a little wider than Inter (A-to-Z
 * check, 14 Dec 2026).
 */
function widths(el: HTMLElement): { room: number; text: number } {
  const style = getComputedStyle(el);
  const room =
    el.getBoundingClientRect().width -
    parseFloat(style.paddingLeft) -
    parseFloat(style.paddingRight) -
    parseFloat(style.borderLeftWidth) -
    parseFloat(style.borderRightWidth);
  const range = document.createRange();
  range.selectNodeContents(el);
  // The laid-out text keeps its full width where "…" hides the end of it.
  return { room, text: range.getBoundingClientRect().width };
}
