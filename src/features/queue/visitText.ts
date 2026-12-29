import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { branchDay } from '@/lib/branchDay';
import { businessDate, minutesBetween, shiftBusinessDate } from '@/lib/dates';
import { formatDuration } from '@/lib/duration';
import { useDates } from '@/lib/useDates';

import type { Appointment } from './api';

type At = (value: Date, timeZone: string, pattern: string) => string;

/**
 * A visit's time, as the queue says it: "13:48 · waiting 52 min" / "waiting 1 h 5 min", "14:30 · in 2 h 5 min" / "2 h 5 min late",
 * "Started 13:48". A booking on another day says its day instead (owner's review, 15 Dec 2026: "in 1110 min" was hard
 * to read): "Tomorrow · 4:00 PM", later "Thu 17 Dec · 4:00 PM". Hours and minutes as in "Late 11 h 37 min".
 */
export function visitWhen(
  item: Pick<Appointment, 'status' | 'scheduled_at' | 'checked_in_at' | 'started_at'>,
  now: Date,
  timeZone: string,
  t: TFunction,
  at: At,
): string {
  const scheduled = new Date(item.scheduled_at);
  const time = at(scheduled, timeZone, 'HH:mm');
  if (item.status === 'waiting') {
    const since = new Date(item.checked_in_at ?? item.scheduled_at);
    return `${time} · ${t('queue.waitingFor', { time: formatDuration(t, Math.max(0, minutesBetween(since, now))) })}`;
  }
  if (item.status === 'booked') {
    const until = minutesBetween(now, scheduled);
    const day = businessDate(scheduled, timeZone);
    const today = businessDate(now, timeZone);
    // Later the same night (1 AM, on a day that ends at 4 AM) counts down like any visit today.
    if (until >= 0 && day !== today && branchDay(scheduled, timeZone) !== branchDay(now, timeZone)) {
      return day === shiftBusinessDate(today, 1)
        ? `${t('queue.days.tomorrow')} · ${time}`
        : at(scheduled, timeZone, 'EEE d MMM · HH:mm');
    }
    return `${time} · ${until >= 0 ? t('queue.inTime', { time: formatDuration(t, until) }) : t('queue.lateTime', { time: formatDuration(t, -until) })}`;
  }
  if (item.status === 'in_progress' && item.started_at) {
    return t('queue.startedAt', { time: at(new Date(item.started_at), timeZone, 'HH:mm') });
  }
  return time;
}

export function useVisitWhen() {
  const { t } = useTranslation();
  const dates = useDates();
  return (item: Appointment, now: Date, timeZone: string): string => visitWhen(item, now, timeZone, t, dates.at);
}
