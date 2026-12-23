import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { ListRow, SectionHeader, Text } from '@/ui';

import { byDay, type DayLine } from './api';

/** Sales and commission of each day; `own`: a stylist's own days, so the name is left out. */
export function CommissionDays({ rows, own }: { rows: DayLine[]; own?: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const row = (r: DayLine, title: string) => (
    <ListRow
      key={`${r.day}-${r.employee_id}`}
      testID={`commission-day-${r.day}-${r.full_name}`}
      title={title}
      meta={[t('commission.sales', { amount: formatMoney(r.sales_minor) })]}
      trailing={
        <Text variant="bodyStrong" tabular>
          {formatMoney(r.commission_minor)}
        </Text>
      }
    />
  );
  if (own)
    return (
      <View style={styles.list}>{rows.map((r) => row(r, dates.day(r.day, 'EEE d MMM')))}</View>
    );
  return (
    <View style={styles.list}>
      {byDay(rows).map((g) => (
        <View key={g.day} style={styles.list}>
          <SectionHeader title={dates.day(g.day, 'EEE d MMM')} />
          {g.rows.map((r) => row(r, r.full_name))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.sm } });
