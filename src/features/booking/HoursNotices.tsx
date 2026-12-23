/** The booking page's notice of Special Hours, from 14 days before until their last day. */
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import type { SpecialNotice } from '@/features/hours/api';
import { useHoursWords } from '@/features/hours/labels';
import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

export function HoursNotices({ notices, today }: { notices: SpecialNotice[] | undefined; today: BusinessDate }) {
  const { t } = useTranslation();
  const dates = useDates();
  const words = useHoursWords();
  if (!notices?.length) return null;
  const day = (d: BusinessDate) => dates.day(d, 'd MMM');
  const line = (s: SpecialNotice) => {
    const span = s.from === s.to ? day(s.from) : `${day(s.from)} – ${day(s.to)}`;
    if (s.kind === 'closed') {
      const text = t('hours.notice.closed', { days: span });
      return s.name || s.names ? `${text} (${words.name(s)})` : text;
    }
    const values = { name: words.name(s), hours: words.hours(s.hours ?? []) };
    const text =
      s.from === s.to
        ? t('hours.notice.on', { ...values, date: day(s.from) })
        : s.from > today
          ? t('hours.notice.from', { ...values, date: day(s.from) })
          : t('hours.notice.until', { ...values, date: day(s.to) });
    return s.friday_hours ? `${text}. ${t('hours.fridayLine', { hours: words.hours(s.friday_hours) })}` : text;
  };
  return (
    <Card variant="tinted" style={styles.lines} testID="booking-hours">
      {notices.map((s) => (
        <Text key={s.id} color="textOnTint">
          {line(s)}
        </Text>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({ lines: { gap: spacing.xs } });
