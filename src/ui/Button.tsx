import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { semantic, spacing, tapTarget, useTheme, type TypeVariant } from '@/theme';

import { Icon, type IconName } from './Icon';
import { useOnBand } from './layoutContext';
import { Text } from './Text';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'inverse'
  /** The next step on a dark card: mint. */
  | 'dark'
  /** The action at the end of a list row: tinted pill (gents "Book now"), outlined (ladies "Add"). */
  | 'row';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  /** primary = filled · secondary = tinted ("Book now") · outline · ghost · danger · inverse = white on colour */
  variant?: ButtonVariant;
  /** lg = full width · md · sm */
  size?: 'lg' | 'md' | 'sm';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
  /**
   * A link (website brief 4.6): on the web it is a real <a href> (crawlers and "open in new tab" work; inside an
   * expo-router <Link asChild> the link passes it, with its own client-side press). External links (WhatsApp, email)
   * open in a new tab on the web; in the phone apps they open with the system.
   */
  href?: string;
  external?: boolean;
  /** The words may take two lines, for a narrow place such as a tile (long words in some languages). */
  wrap?: boolean;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  loading,
  disabled,
  accessibilityHint,
  testID,
  href,
  external,
  wrap,
}: ButtonProps) {
  const theme = useTheme();
  const { colors } = theme;
  // In the header bar the main button is white with the look's colour ("+ New"), so it stands out on every colour.
  const onBand = useOnBand();
  const inactive = disabled || loading;
  // While it works it keeps its own colour, so the turning sign is easy to see (on grey, the white one was not).
  const grey = inactive && !loading;
  const look: Exclude<ButtonVariant, 'row'> =
    variant === 'row'
      ? theme.variants.listAction === 'tinted'
        ? 'secondary'
        : 'outline'
      : onBand && (variant === 'primary' || variant === 'secondary')
        ? 'inverse'
        : variant;

  const palette = {
    primary: {
      bg: colors.primaryAction,
      pressed: colors.primaryActionPressed,
      fg: colors.onPrimary,
    },
    secondary: { bg: colors.primary50, pressed: colors.primary100, fg: colors.primaryText },
    // Secondary actions (redesign brief, Part 4): white with a navy border and navy words.
    outline: { bg: colors.surface, pressed: colors.background, fg: colors.text },
    ghost: { bg: 'transparent', pressed: colors.primary50, fg: colors.primaryText },
    danger: { bg: semantic.error.main, pressed: semantic.error.hover, fg: colors.onAccent },
    dark: { bg: colors.darkAction, pressed: colors.darkActionPressed, fg: colors.onDarkAction },
    inverse: { bg: colors.surface, pressed: colors.primary50, fg: colors.primaryText },
  }[look];

  const height = { lg: theme.sizes.buttonLg, md: theme.sizes.buttonMd, sm: theme.sizes.buttonSm }[
    size
  ];
  // Small actions are pills in the Barber kit, small rounded rectangles in Fashly.
  const radius =
    onBand || (size === 'sm' && theme.variants.listAction === 'tinted')
      ? theme.radius.pill
      : size === 'sm'
        ? theme.radius.sm
        : theme.radius.button;
  const textVariant: TypeVariant = size === 'lg' ? 'h4' : size === 'md' ? 'bodyStrong' : 'small';
  const fg = grey ? colors.textDisabled : palette.fg;

  return (
    <Pressable
      testID={testID}
      onPress={onPress ?? (href && Platform.OS !== 'web' ? () => void Linking.openURL(href) : undefined)}
      disabled={inactive}
      {...(href && Platform.OS === 'web'
        ? ({ href, hrefAttrs: external ? { target: '_blank', rel: 'noopener noreferrer' } : undefined } as object)
        : {})}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      aria-disabled={inactive}
      aria-busy={loading}
      hitSlop={Math.max(0, Math.ceil((tapTarget - height) / 2))}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: height,
          ...(wrap ? { paddingVertical: spacing.xs } : null),
          borderRadius: radius,
          paddingHorizontal: wrap ? 0 : size === 'sm' ? spacing.md : spacing.xl,
          backgroundColor: grey
            ? look === 'ghost' || look === 'outline'
              ? 'transparent'
              : colors.inputFill
            : pressed
              ? palette.pressed
              : palette.bg,
        },
        size === 'lg' && styles.full,
        look === 'outline' && {
          borderWidth: 1,
          borderColor: grey ? colors.neutral.n50 : colors.text,
        },
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={[styles.row, wrap && styles.wrap]}>
          {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} /> : null}
          <Text
            variant={textVariant}
            weight={size === 'lg' ? 'bold' : 'semibold'}
            style={[{ color: fg }, styles.words]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Never wider than its place: long words (French, Portuguese on a small phone) take a second line.
  base: { alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  full: { alignSelf: 'stretch' },
  row: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // The icon sits above the words, so one long word still fits.
  wrap: { flexDirection: 'column', gap: spacing.xs },
  words: { flexShrink: 1, textAlign: 'center' },
  pressed: { transform: [{ scale: 0.98 }] },
});
