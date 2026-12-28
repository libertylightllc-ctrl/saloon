import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { semantic, spacing, useTheme } from '@/theme';
import { Card, Text } from '@/ui';
import { BarChart } from '@/ui/LazyBarChart';

import { BarRows } from './BarRows';
import { barLayout, labelRoom } from './chartLayout';
import type { ReportView } from './definitions';

/** Whole currency units on the axis, shortened: 1,250 → "1.3k". */
function axisLabel(label: string): string {
  const n = Number(label);
  if (!Number.isFinite(n)) return label;
  const abs = Math.abs(n);
  if (abs >= 1000) return `${n < 0 ? '-' : ''}${(abs / 1000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

/** A round step for the axis (1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 × a power of ten): lines read 0 · 250 · 500 · 750 · 1k. */
export function niceStep(rough: number): number {
  if (rough <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((f) => f * power >= rough) ?? 10;
  return step * power;
}

const SECTIONS = 4;
/** Room after the last bar, so its label is not cut off at the card's edge. */
const END_SPACE = 16;

/** The report's bar chart. Negative bars (a short till) are drawn below the line in the error colour. */
export function ReportChart({ chart }: { chart: ReportView['chart'] }) {
  // Urdu's Nastaliq letters are taller than the 18 px the chart gives a label: room for them (Batch 2, item 10).
  const tall = useTranslation().i18n.language === 'ur';
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const bars = chart.bars;
  const unit = chart.money ? 100 : 1;
  const values = bars.map((b) => b.value / unit);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const plot = width - 48 - spacing.sm - END_SPACE;
  const layout = barLayout(plot, bars.length, labelRoom(bars.map((b) => b.label)));
  // Counts (days, visits) step in whole numbers, so the axis never reads 3 · 2 · 1 · 0 · 0.
  const step = chart.money ? niceStep(Math.max(max, -min) / SECTIONS) : Math.max(1, niceStep(Math.max(max, -min) / SECTIONS));
  // Below the line (a short till): whole steps of the same size.
  const below = min < 0 ? Math.ceil(-min / step) : 0;
  const summary = bars
    .filter((b) => b.value !== 0)
    .map((b) => `${b.label}: ${chart.money ? formatMoney(b.value) : b.value}`)
    .join(', ');

  return (
    <Card variant="outlined" style={styles.card}>
      <Text variant="bodyStrong">{chart.title}</Text>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${chart.title}. ${summary}`}
        testID="report-chart"
      >
        {chart.names && bars.length > 0 ? (
          <BarRows bars={bars} money={chart.money} />
        ) : width > 0 && bars.length > 0 && (max > 0 || min < 0) ? (
          <BarChart
            data={bars.map((b, i) => ({
              value: b.value / unit,
              label: i % layout.everyNth === 0 ? b.label : '',
              frontColor: b.value < 0 ? semantic.error.main : theme.colors.primary500,
            }))}
            width={width - 48}
            height={160}
            barWidth={layout.barWidth}
            spacing={layout.gap}
            initialSpacing={spacing.sm}
            endSpacing={END_SPACE}
            barBorderRadius={3}
            noOfSections={SECTIONS}
            maxValue={max > 0 ? step * SECTIONS : undefined}
            stepValue={max > 0 ? step : undefined}
            mostNegativeValue={below ? -step * below : undefined}
            noOfSectionsBelowXAxis={below}
            formatYLabel={axisLabel}
            yAxisLabelWidth={40}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={theme.colors.gridLine}
            rulesColor={theme.colors.gridLineSoft}
            yAxisTextStyle={{ color: theme.colors.textSecondary, fontSize: 12 }}
            xAxisLabelTextStyle={{
              color: theme.colors.textSecondary,
              fontSize: 12,
              transform: [{ translateX: layout.shift }],
            }}
            labelWidth={layout.labelWidth}
            xAxisLabelsHeight={tall ? 30 : undefined}
            // The taller label box grows upwards, into the bars: moved down by the extra 12 px.
            xAxisLabelsVerticalShift={tall ? 12 : undefined}
            labelsExtraHeight={tall ? 12 : undefined}
            disableScroll
            isAnimated={false}
          />
        ) : (
          <Text variant="small" color="textSecondary" style={styles.none}>
            —
          </Text>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  none: { paddingVertical: spacing.lg, textAlign: 'center' },
});
