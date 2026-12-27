import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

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
  // The full date when it fits on one line, else the short one ("Wed 16 Dec"), at any width and in any language:
  // the full date is measured, unseen, beside the room the bar leaves for it.
  const full = dates.day(date, 'EEEE d MMMM');
  const [room, setRoom] = useState(0);
  const [needed, setNeeded] = useState(0);
  const fits = room === 0 || needed === 0 || needed <= room;
  return (
    <View style={styles.bar}>
      <IconButton
        icon="chevronLeft"
        variant="main"
        accessibilityLabel={t('queue.calendar.previousDay')}
        onPress={() => onDate(shiftBusinessDate(date, -1))}
        testID="calendar-prev-day"
      />
      <View style={styles.label} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        <Text variant="h4" numberOfLines={1} align="center" testID="calendar-date">
          {fits ? full : dates.day(date, 'EEE d MMM')}
        </Text>
        <View style={styles.measure} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
          <Text variant="h4" style={styles.measureText} onLayout={(e) => setNeeded(Math.ceil(e.nativeEvent.layout.width))}>
            {full}
          </Text>
        </View>
      </View>
      <IconButton
        icon="chevronRight"
        variant="main"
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
  label: { flex: 1, overflow: 'hidden' },
  // Wide enough for any date on one line; clipped by the label, so nothing shows or scrolls.
  measure: { position: 'absolute', top: 0, start: 0, width: 2000, flexDirection: 'row', opacity: 0 },
  measureText: { flexShrink: 0 },
});
