import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useAdminCompany } from '@/features/company/api';
import { businessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, StatusPill, Text } from '@/ui';

/** Shown from this many days before the licence date (Part 1.3; the email goes the same day). */
export const LICENCE_NOTICE_DAYS = 30;

/** Days from today (Dubai's date, as the reminder email counts them) to the licence date. */
export function licenceDaysLeft(expires: string, today = businessDate()): number {
  return differenceInCalendarDays(parseISO(expires), parseISO(today));
}

/**
 * The company licence (still-open brief of 29 Nov 2026, Part 1.3): on the Overview from 30 days before it expires
 * ("Company licence expires on 30 Jun 2027 · in 12 days"), and once it has passed ("expired on …", in red). Nothing
 * when no date is set or it is further away.
 */
export function LicenceNotice() {
  const { t } = useTranslation();
  const dates = useDates();
  const company = useAdminCompany().data;
  const expires = company?.licence_expires_on;
  if (!expires) return null;
  const left = licenceDaysLeft(expires);
  if (left > LICENCE_NOTICE_DAYS) return null;
  const date = dates.day(expires, 'd MMM yyyy');
  const past = left < 0;
  return (
    <Card variant="outlined" style={styles.card} testID="console-licence">
      <StatusPill
        tone={past ? 'error' : 'warning'}
        label={t(past ? 'console.company.licence.expiredPill' : 'console.company.licence.soonPill')}
      />
      <Text variant="bodyStrong">
        {past
          ? t('console.company.licence.expired', { date })
          : left === 0
            ? t('console.company.licence.today', { date })
            : t('console.company.licence.soon', { date, count: left })}
      </Text>
      <Text variant="small" color="textSecondary">
        {t('console.company.licence.hint')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
});
