import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, IconButton, Text } from '@/ui';

/** The calendar's day: arrows to the day before and after, the date, and "Today". Arrows mirror right to left. */
export function CalendarDayBar({
  date,
  today,
  onDate,
}: {
  date: BusinessDate;
  today: BusinessDate;
  onDate: (date: BusinessDate) => void;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  // A small phone (320 px) has room only for the short date: "Wed 16 Dec".
  const narrow = useWindowDimensions().width < 380;
  return (
    <View style={styles.bar}>
      <IconButton
        icon="chevronLeft"
        accessibilityLabel={t('queue.calendar.previousDay')}
        onPress={() => onDate(shiftBusinessDate(date, -1))}
        testID="calendar-prev-day"
      />
      <Text variant="h4" numberOfLines={1} style={styles.label} align="center" testID="calendar-date">
        {dates.day(date, narrow ? 'EEE d MMM' : 'EEEE d MMMM')}
      </Text>
      <IconButton
        icon="chevronRight"
        accessibilityLabel={t('queue.calendar.nextDay')}
        onPress={() => onDate(shiftBusinessDate(date, 1))}
        testID="calendar-next-day"
      />
      <Button
        label={t('queue.days.today')}
        size="sm"
        variant={date === today ? 'secondary' : 'outline'}
        disabled={date === today}
        onPress={() => onDate(today)}
        testID="calendar-today"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1 },
});
