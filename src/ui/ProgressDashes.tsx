import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

export interface ProgressDashesProps {
  total: number;
  /** step: index of the current step · progress: number of steps done */
  current: number;
  mode?: 'step' | 'progress';
  onBand?: boolean;
  /** On a screen's coloured title bar: the current step in the bar's own mark (white on pink, mint on navy), the others
   *  the same mark faded, so they stand out on every colour a salon can have (owner, 1 Jan 2027). */
  onHeader?: boolean;
}

/** How strong the other steps are on the title bar. */
export const HEADER_DASH_FADE = 0.4;

/** Onboarding dashes (active one long and coloured) or setup progress. */
export function ProgressDashes({ total, current, mode = 'step', onBand, onHeader }: ProgressDashesProps) {
  const { colors } = useTheme();
  const on = onHeader ? colors.headerMark : onBand ? colors.navMark : colors.primary500;
  const off = onHeader ? colors.headerMark : onBand ? colors.bandLine : colors.primary200;

  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      // aria-* rather than accessibilityValue: the web build passes only these on, so screen readers hear "6 of 7"
      // and a progress meter is told apart from a loading spinner (which has no value).
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={mode === 'step' ? current + 1 : current}
    >
      {Array.from({ length: total }, (_, i) => {
        const active = mode === 'step' ? i === current : i < current;
        return (
          <View
            key={i}
            style={[
              styles.dash,
              onHeader && styles.onHeader,
              mode === 'step' ? { width: active ? 32 : 16 } : styles.even,
              { backgroundColor: active ? on : off },
              onHeader && !active && { opacity: HEADER_DASH_FADE },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dash: { height: 4, borderRadius: 2 },
  onHeader: { height: 6, borderRadius: 3 },
  even: { flex: 1, maxWidth: 28 },
});
