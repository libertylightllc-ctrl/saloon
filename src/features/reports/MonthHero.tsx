/** The month's sales, large, with a bar for each week (redesign, step 5). The same sales as in the table, before refunds. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatAmount, formatMoney, sum } from '@/lib/money';
import { DirectionView, spacing, useTheme } from '@/theme';
import { FitText, Text } from '@/ui';

import type { MonthlyDay } from './api';
import { weeksOf } from './weeks';

const BAR = 84;

export function MonthHero({ days }: { days: readonly MonthlyDay[] }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const weeks = weeksOf(days);
  const max = Math.max(...weeks.map((w) => w.total), 0);
  const total = sum(days.map((d) => d.sales_minor));
  return (
    <View style={[styles.card, { backgroundColor: colors.band, borderRadius: radius.card }]} testID="report-kpi-sales">
      <Text variant="small" weight="semibold" color="onBandMuted" accessibilityRole="header">
        {t('reports.kpi.sales')}
      </Text>
      <FitText variant="h1" weight="bold" color="onBand" tabular testID="report-kpi-sales-value">
        {formatMoney(total)}
      </FitText>
      {max > 0 ? (
        <DirectionView direction="ltr" style={styles.bars}>
          {weeks.map((w) => {
            const best = w.total === max;
            const name = w.from === w.to ? String(w.from) : `${w.from}–${w.to}`;
            return (
              <View key={w.from} style={styles.bar} accessibilityLabel={`${name}: ${formatMoney(w.total)}`}>
                <Text variant="micro" weight="semibold" tabular numberOfLines={1} align="center" color={best ? 'onBand' : 'onBandMuted'}>
                  {w.total > 0 ? formatAmount(w.total) : ''}
                </Text>
                <View style={[styles.fill, { height: Math.max(3, Math.round((w.total / max) * BAR)), backgroundColor: best ? colors.darkAction : colors.barOnDark }]} />
                <Text variant="micro" tabular align="center" numberOfLines={1} color="onBandMuted">
                  {name}
                </Text>
              </View>
            );
          })}
        </DirectionView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.lg },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.sm },
  bar: { flex: 1, minWidth: 0, gap: spacing.xs },
  fill: { borderTopStartRadius: 6, borderTopEndRadius: 6 },
});
