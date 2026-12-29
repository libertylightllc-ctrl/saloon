import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { ScrollRow, Text } from '@/ui';
import { chosenProps } from '@/ui/chosen';

import type { Column } from './layout';

/** A phone's calendar shows one person (or room) at a time: a card for each, with their bookings of the day under the name. */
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
        return (
          <Pressable
            key={column.key}
            onPress={() => onChoose(i)}
            accessibilityRole="button"
            {...chosenProps(on)}
            accessibilityLabel={t('queue.calendar.personBookings', { name: column.name, n })}
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: on ? colors.primary50 : colors.surface, borderColor: on ? colors.primary500 : colors.fieldLine },
              pressed && styles.pressed,
            ]}
            testID={`calendar-who-${column.key}`}
          >
            <Text weight="bold" color={on ? 'primaryText' : 'text'}>
              {column.name}
            </Text>
            <Text variant="small" weight="semibold" tabular color={on ? 'primaryText' : 'textSecondary'}>
              {n ? t('queue.calendar.visits', { count: n }) : column.leave ? t(`leave.on.${column.leave}`) : column.shift === 'off' ? t(column.closed ? 'queue.calendar.closed' : 'queue.calendar.dayOff') : t('queue.emptyDay.isFree')}
            </Text>
          </Pressable>
        );
      })}
    </ScrollRow>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  button: { minWidth: 84, minHeight: 52, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: spacing.md, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
