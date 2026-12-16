/** How leave reads on screen: type names in the reader's language, pay, half days, days and date ranges. */
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { parseISO } from 'date-fns/parseISO';
import { useTranslation } from 'react-i18next';

import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import type { Tone } from '@/theme';

import type { Leave, LeaveHalf, LeavePay, LeaveStatus, StarterKey } from './api';

const STARTERS: StarterKey[] = ['annual', 'sick', 'unpaid', 'other'];

export const STATUS_TONE: Record<LeaveStatus, Tone> = {
  requested: 'warning',
  approved: 'success',
  declined: 'error',
  cancelled: 'neutral',
};

/** 3 → "3", 2.5 → "2.5", -1 → "-1". */
export const formatDays = (n: number) => String(Math.round(n * 100) / 100);

/** Calendar days a leave covers (every day counts for pay); a half day is half. */
export function leaveDays(l: { start_date: BusinessDate; end_date: BusinessDate; half: LeaveHalf | null }): number {
  return l.half ? 0.5 : differenceInCalendarDays(parseISO(l.end_date), parseISO(l.start_date)) + 1;
}

/** A starter type in the reader's language until the owner renames it; a name the owner typed stays as typed. */
export function useLeaveTypeName() {
  const { t } = useTranslation();
  return (type: { key: StarterKey | null; name: string | null } | null | undefined) =>
    !type ? '—' : type.name ?? (type.key && STARTERS.includes(type.key) ? t(`leave.types.${type.key}`) : '—');
}

export function useLeaveWords() {
  const { t } = useTranslation();
  const dates = useDates();
  const typeName = useLeaveTypeName();
  const days = (n: number) => t('leave.days', { count: Math.round(n * 10) / 10 });
  return {
    typeName,
    days,
    pay: (pay: LeavePay) => t(`leave.pay.${pay}`),
    status: (status: LeaveStatus) => t(`leave.status.${status}`),
    /** "Tue 12 Jan", or "12 Jan – 14 Jan". */
    range: (l: { start_date: BusinessDate; end_date: BusinessDate }) =>
      l.start_date === l.end_date
        ? dates.day(l.start_date, 'EEE d MMM')
        : t('leave.range', { from: dates.day(l.start_date, 'd MMM'), to: dates.day(l.end_date, 'd MMM') }),
    /** "Morning", "Afternoon", or "3 Days". */
    length: (l: Pick<Leave, 'start_date' | 'end_date' | 'half'>) => (l.half ? t(`leave.half.${l.half}`) : days(leaveDays(l))),
  };
}
