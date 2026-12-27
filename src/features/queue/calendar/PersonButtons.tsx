import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spacing, tapTarget, useTheme } from '@/theme';
import { ScrollRow, Text } from '@/ui';
import { chosenProps } from '@/ui/chosen';

import type { Column } from './layout';

/** A phone's calendar shows one person (or room) at a time: a button for each, with their bookings of the day ("Sara 2"). */
export function PersonButtons({
  columns,
  bookings,
  chosen,
  onChoose,
}: {
  columns: readonly Column[];
  bookings: ReadonlyMap<string, number>;
  chosen: number;
  onChoose: (index: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <ScrollRow contentContainerStyle={styles.row} chosen={chosen} testID="calendar-people">
      {columns.map((column, i) => {
        const on = i === chosen;
        const n = bookings.get(column.key) ?? 0;
        const ink = on ? colors.onAccent : colors.text;
        return (
          <Pressable
            key={column.key}
            onPress={() => onChoose(i)}
            accessibilityRole="button"
            {...chosenProps(on)}
            accessibilityLabel={t('queue.calendar.personBookings', { name: column.name, n })}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: on ? colors.primary500 : colors.surface, borderColor: on ? colors.primary500 : colors.border },
              pressed && styles.pressed,
            ]}
            testID={`calendar-who-${column.key}`}
          >
            <Text weight={on ? 'semibold' : 'medium'} style={{ color: ink }}>
              {column.name}
            </Text>
            <View>
              <Text weight="semibold" tabular style={{ color: on ? colors.onAccent : n ? colors.primaryText : colors.textSecondary }}>
                {n}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollRow>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: tapTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: tapTarget / 2,
    borderWidth: 1,
  },
  pressed: { opacity: 0.7 },
});
