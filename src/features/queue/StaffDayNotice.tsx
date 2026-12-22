/**
 * New Booking / Walk-in (Release 2): the chosen person's leave or Day Off that day. Leave is never bookable (the server
 * refuses it too); a Day Off is a warning with Book Anyway.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useHoursDays } from '@/features/hours/api';
import { useLeaveDay } from '@/features/leave/api';
import { clockPattern } from '@/lib/clock';
import { formatTimeOfDay, type BusinessDate } from '@/lib/dates';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

import { minuteOfDay } from './calendar/layout';
import { useShifts } from './calendar/useCalendarData';

export type StaffDay = { state: null } | { state: 'leave' | 'leaveNow' | 'dayOff' } | { state: 'leaveMorning' | 'leaveAfternoon'; split: number };

/** Weekday of a business date, Sunday 0 (as rosters store it). */
const weekdayOf = (date: BusinessDate) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getDay();
};

export function useStaffDay(employeeId: string | null, date: BusinessDate, walkIn: boolean): StaffDay {
  const { business, branch } = useWorkspace();
  const leaves = useLeaveDay(business.id, branch.id, date, Boolean(employeeId));
  const shifts = useShifts(business.id);
  const special = useHoursDays(branch.id, date, date, Boolean(employeeId)).data?.[0]?.staff;
  if (!employeeId) return { state: null };
  const mark = leaves.data?.get(employeeId);
  if (mark && walkIn) {
    // A walk-in starts now: refused while the person is on leave (the half day they are away included).
    const now = minuteOfDay(new Date().toISOString(), date, business.timezone);
    if (mark.leave === 'day' || (mark.leave === 'morning' ? now < mark.split : now >= mark.split)) return { state: 'leaveNow' };
  } else if (mark) {
    if (mark.leave === 'day') return { state: 'leave' };
    return { state: mark.leave === 'morning' ? 'leaveMorning' : 'leaveAfternoon', split: mark.split };
  }
  // Special Hours say who works that day; a closed branch or a day off offers no times, so there is nothing to warn of.
  if (special) return { state: null };
  // A Day Off: the person has a roster, with no shift that weekday.
  const rows = (shifts.data ?? []).filter((s) => s.employee_id === employeeId);
  if (rows.length > 0 && !rows.some((s) => s.weekday === weekdayOf(date))) return { state: 'dayOff' };
  return { state: null };
}

export function StaffDayNotice({
  day,
  name,
  bookAnyway,
  onBookAnyway,
}: {
  day: StaffDay;
  name: string;
  bookAnyway: boolean;
  onBookAnyway: () => void;
}) {
  const { t, i18n } = useTranslation();
  if (day.state === null || (day.state === 'dayOff' && bookAnyway)) return null;
  const time = 'split' in day ? formatTimeOfDay(Math.floor(day.split / 60), day.split % 60, clockPattern('HH:mm'), i18n.language) : '';
  const text =
    day.state === 'dayOff'
      ? t('queue.dayOff', { name })
      : day.state === 'leaveMorning'
        ? t('queue.onLeaveMorning', { name, time })
        : day.state === 'leaveAfternoon'
          ? t('queue.onLeaveAfternoon', { name, time })
          : t(day.state === 'leaveNow' ? 'queue.onLeaveNow' : 'queue.onLeave', { name });
  return (
    <Card variant="tinted" style={styles.box} testID={`staff-day-${day.state}`}>
      <Text color="textOnTint">{text}</Text>
      {day.state === 'dayOff' ? <Button label={t('queue.bookAnyway')} variant="outline" size="sm" onPress={onBookAnyway} testID="book-anyway" /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
});
