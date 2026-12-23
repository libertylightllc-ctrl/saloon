/** One line on the queue and the calendar: closed today, today's special hours, or a break with when it ends. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { minuteOfDay } from '@/features/queue/calendar/layout';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import type { HoursDay } from './api';
import { breakNow, closedDay } from './dayHours';
import { useHoursWords } from './labels';
import { minuteText } from './time';

/** `now`: only for the running day; it shows a break under way. */
export function DayHoursNotice({ day, now }: { day: HoursDay | undefined; now?: Date | null }) {
  const { t } = useTranslation();
  const words = useHoursWords();
  const { business } = useWorkspace();
  if (!day) return null;
  const pause = now ? breakNow(day, minuteOfDay(now.toISOString(), day.date, business.timezone)) : null;
  const closed = closedDay(day);
  const label = day.special ? words.name(day.special) : '';
  if (!day.special && !pause) return null;
  return (
    <Card variant="tinted" testID="day-hours">
      <View style={styles.lines}>
        {day.special ? (
          <Text color="textOnTint" testID="day-hours-special">
            {closed ? (day.special.name || day.special.names ? t('hours.closedFor', { name: label }) : t('hours.closed')) : `${label} · ${words.hours(day.open ?? [])}`}
          </Text>
        ) : null}
        {pause ? (
          <Text color="textOnTint" testID="day-hours-break">
            {t('hours.onBreak', { name: words.breakName(pause.now), time: minuteText(pause.until) })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ lines: { gap: spacing.xs } });
