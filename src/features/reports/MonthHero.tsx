/** The month's sales, large, with a bar for each week (redesign, step 5). The same sales as in the table, before refunds. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatAmount, formatMoney, sum } from '@/lib/money';
import { DirectionView, spacing, useTheme } from '@/theme';
import { FitText, Text } from '@/ui';

import type { MonthlyDay } from './api';
import { weeksOf } from './weeks';

const BAR = 84;

export function MonthHero({ days, compared }: { days: readonly MonthlyDay[]; compared?: { diff: number; period: string } | null }) {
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
      {compared ? (
        <Text variant="small" color="onBandMuted" testID="report-against-last-month">
          <Text variant="small" weight="bold" tabular style={{ color: compared.diff > 0 ? colors.darkAction : colors.onBand }}>
            {`${compared.diff > 0 ? '↑ ' : compared.diff < 0 ? '↓ ' : ''}${formatMoney(Math.abs(compared.diff))}`}
          </Text>
          {` ${t('reports.comparedWith', { period: compared.period })}`}
        </Text>
      ) : null}
      {max > 0 ? (
        <DirectionView direction="ltr" style={styles.bars}>
          {weeks.map((w) => {
            const best = w.total === max;
            const name = w.from === w.to ? String(w.from) : `${w.from}–${w.to}`;
            return (
              <View key={w.from} style={styles.bar} accessibilityLabel={`${name}: ${formatMoney(w.total)}`}>
                {/* Each amount has its bar's width only: smaller where five of them are tight, never cut. */}
                <FitText variant="micro" weight="semibold" tabular align="center" minScale={0.6} color={best ? 'onBand' : 'onBandMuted'}>
                  {w.total > 0 ? formatAmount(w.total) : ' '}
                </FitText>
                <View style={[styles.fill, { height: Math.max(3, Math.round((w.total / max) * BAR)), backgroundColor: best ? colors.darkAction : colors.barOnDark }]} />
                <FitText variant="micro" tabular align="center" minScale={0.7} color="onBandMuted">
                  {name}
                </FitText>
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
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: spacing.sm },
  bar: { flex: 1, minWidth: 0, gap: spacing.xs },
  fill: { borderTopStartRadius: 6, borderTopEndRadius: 6 },
});
