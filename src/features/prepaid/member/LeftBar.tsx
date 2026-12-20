import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Text } from '@/ui';

import { leftShare } from './look';

/**
 * "Blow-Dry: 9 of 10 left" with a bar of what is left (Release 3.1, part E). The bar fills from the start edge, so it
 * reads the right way round in Arabic and Urdu.
 */
export function LeftBar({
  label,
  left,
  total,
  testID,
}: {
  label: string;
  left: number;
  total: number;
  testID?: string;
}) {
  const theme = useTheme();
  const share = leftShare(left, total);
  return (
    <View style={styles.wrap} testID={testID}>
      <Text tabular>{label}</Text>
      <View
        style={[
          styles.track,
          { backgroundColor: theme.colors.primary100, borderRadius: theme.radius.pill },
        ]}
        accessibilityRole="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={left}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${share * 100}%`,
              backgroundColor: theme.colors.primary500,
              borderRadius: theme.radius.pill,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  track: { height: 6, overflow: 'hidden' },
  fill: { height: '100%' },
});
