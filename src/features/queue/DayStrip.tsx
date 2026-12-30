import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { dayKey } from '@/lib/dayKey';
import { useDates } from '@/lib/useDates';
import { useTheme } from '@/theme';
import { FitText, Text } from '@/ui';
import { chosenProps } from '@/ui/chosen';

/** Seven days side by side, the chosen one in the salon's colour (design step 2). It stands above the calendar: no letters under 12. */
export function DayStrip({ first, chosen, today, onChoose }: { first: BusinessDate; chosen: BusinessDate; today: BusinessDate; onChoose: (date: BusinessDate) => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { colors } = useTheme();
  // The smallest phones: a seventh of the row is less than "الخميس" needs, so each day takes the room of its word.
  const small = useWindowDimensions().width < 360;
  return (
    <View style={styles.row} testID="day-strip">
      {Array.from({ length: 7 }, (_, i) => shiftBusinessDate(first, i)).map((date) => {
        const on = date === chosen;
        return (
          <Pressable
            key={date}
            onPress={() => onChoose(date)}
            accessibilityRole="button"
            accessibilityLabel={dates.day(date, 'EEEE d MMMM')}
            {...chosenProps(on)}
            testID={`day-${date}`}
            style={({ pressed }) => [
              styles.day,
              small && styles.byWord,
              { backgroundColor: on ? colors.primary500 : date < today ? 'transparent' : colors.surface, borderColor: on ? colors.primary500 : colors.border },
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.name}>
              <FitText variant="small" weight="semibold" align="center" minScale={12 / 13} style={{ color: on ? colors.onAccent : colors.textSecondary }}>
                {date === today ? t('common.todayShort') : t(`common.days.${dayKey(date)}`)}
              </FitText>
            </View>
            <Text weight="bold" align="center" tabular style={{ color: on ? colors.onAccent : colors.text }}>
              {dates.day(date, 'd')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, maxWidth: 720, width: '100%' },
  day: { flex: 1, minWidth: 0, minHeight: 52, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  byWord: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  name: { alignSelf: 'stretch' },
  pressed: { opacity: 0.7 },
});
