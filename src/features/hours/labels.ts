/** How Special Hours, breaks and their days are written, in the reader's language and clock. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';

import type { Break, HolidayNames, SpecialNotice } from './api';
import { rangesText, type MinuteRange } from './time';

export const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export function useHoursWords() {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const language = i18n.language;
  return useMemo(() => {
    const holidayName = (names: HolidayNames | null | undefined) => names?.[language as keyof HolidayNames] ?? names?.en ?? null;
    return {
      holidayName,
      /** The owner's own name, else the holiday's in this language, else what it is. */
      name: (s: Pick<SpecialNotice, 'name' | 'names' | 'kind'>): string =>
        s.name ?? holidayName(s.names) ?? t(s.kind === 'closed' ? 'hours.closed' : 'hours.title'),
      days: (from: BusinessDate, to: BusinessDate): string =>
        from === to
          ? dates.day(from, 'EEE d MMM yyyy')
          : `${dates.day(from, from.slice(0, 4) === to.slice(0, 4) ? 'd MMM' : 'd MMM yyyy')} – ${dates.day(to, 'd MMM yyyy')}`,
      hours: (ranges: readonly MinuteRange[]): string => rangesText(ranges, language),
      breakName: (b: Pick<Break, 'key' | 'name'>): string => b.name ?? t(`hours.breaks.names.${b.key}`),
      weekdays: (days: readonly number[]): string =>
        days.length === 7 ? t('hours.everyDay') : days.map((d) => t(`common.days.${WEEKDAY_KEYS[d]!}`)).join(language === 'ar' || language === 'ur' ? '، ' : ', '),
    };
  }, [dates, language, t]);
}
