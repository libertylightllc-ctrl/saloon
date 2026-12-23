import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { semantic, spacing, useTheme, type Tone } from '@/theme';

import { Text } from './Text';

export const STATUS_TONE = {
  booked: 'primary',
  waiting: 'warning',
  in_progress: 'info',
  completed: 'success',
  paid: 'success',
  approved: 'success',
  valid: 'success',
  no_show: 'error',
  overdue: 'error',
  expired: 'error',
  out_of_stock: 'error',
  pending_approval: 'warning',
  due_soon: 'warning',
  low: 'warning',
  cancelled: 'neutral',
  reversed: 'neutral',
  archived: 'neutral',
} as const satisfies Record<string, Tone>;

export type StatusKey = keyof typeof STATUS_TONE;

/** Surface background + pressed-colour text (white on the main colours fails contrast). */
export function useToneColors(tone: Tone): { fill: string; ink: string; border: string } {
  const { colors } = useTheme();
  if (tone === 'primary')
    return { fill: colors.primary50, ink: colors.primary700, border: colors.primary100 };
  if (tone === 'neutral')
    return { fill: colors.neutral.n20, ink: colors.neutral.n80, border: colors.neutral.n40 };
  const set = semantic[tone];
  return { fill: set.surface, ink: set.pressed, border: set.border };
}

export interface StatusPillProps {
  status?: StatusKey;
  tone?: Tone;
  /** Defaults to the translated status name. */
  label?: string;
  /** Smaller, for tight places (a visit on the calendar). */
  compact?: boolean;
  /** Long words take a second line instead of running out of a narrow tile. */
  wrap?: boolean;
  /** What a screen reader says, when the colour carries meaning the words don't (the Member badge's state). */
  accessibilityLabel?: string;
  testID?: string;
}

export function StatusPill({
  status,
  tone,
  label,
  compact,
  wrap,
  accessibilityLabel,
  testID,
}: StatusPillProps) {
  const { t } = useTranslation();
  const colors = useToneColors(tone ?? (status ? STATUS_TONE[status] : 'neutral'));
  return (
    <View
      style={[styles.pill, compact && styles.compact, wrap && styles.wrap, { backgroundColor: colors.fill }]}
      accessible={accessibilityLabel ? true : undefined}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      <View style={[styles.dot, { backgroundColor: colors.ink }]} />
      <Text
        variant={compact ? 'micro' : 'small'}
        weight="medium"
        style={[{ color: colors.ink }, wrap && styles.words]}
        numberOfLines={wrap ? undefined : 1}
      >
        {label ?? (status ? t(`status.${status}`) : '')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 24,
    paddingHorizontal: spacing.sm,
    borderRadius: 999,
  },
  compact: { minHeight: 16, paddingHorizontal: spacing.xs, gap: 3 },
  wrap: { maxWidth: '100%', paddingVertical: 2, borderRadius: 12 },
  words: { flexShrink: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
