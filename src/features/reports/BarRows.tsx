import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { semantic, spacing, useTheme } from '@/theme';
import { Text } from '@/ui';

/**
 * A chart of people, items or kinds: the whole name and its amount on one line, the bar under it (owner's layout brief,
 * 28 Dec 2026). Under upright bars a name had about 60 px and long ones ended in "…", on a computer too.
 */
export function BarRows({ bars, money }: { bars: { label: string; value: number }[]; money: boolean }) {
  const theme = useTheme();
  const top = Math.max(1, ...bars.map((b) => Math.abs(b.value)));
  return (
    <View style={styles.list}>
      {bars.map((b, i) => (
        <View key={i} style={styles.item}>
          <View style={styles.words}>
            <Text variant="small" style={styles.name}>
              {b.label}
            </Text>
            <Text variant="small" weight="semibold" tabular>
              {money ? formatMoney(b.value) : String(b.value)}
            </Text>
          </View>
          <View style={[styles.track, { backgroundColor: theme.colors.divider }]}>
            <View
              style={[
                styles.bar,
                { width: `${(Math.abs(b.value) / top) * 100}%`, backgroundColor: b.value < 0 ? semantic.error.main : theme.colors.primary500 },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  item: { gap: spacing.xs },
  words: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  name: { flex: 1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
});
