import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { countryName } from '@/lib/countries';
import { formatBusinessDate } from '@/lib/dates';
import { chartSeries, spacing, useTheme } from '@/theme';
import { Card, QueryState, Text } from '@/ui';
import { BarChart } from '@/ui/LazyBarChart';

import { niceStep } from '@/features/reports/ReportChart';

import { useSignups } from './overviewApi';
import { OTHER, stackSignups } from './signups';

const SECTIONS = 4;
const END_SPACE = 16;
/** What a date under a bar needs ("28 Dec"), with clear space to the next. */
const LABEL_ROOM = 52;

/**
 * B8 New sign-ups (owner's brief, Part B): new salons each week for the last 12 weeks, stacked by country (the top
 * five, the rest as Other), with a legend of the 12 weeks' totals. Test salons are left out.
 */
export function SignupsChart() {
  const query = useSignups();
  return <QueryState query={query}>{(s) => <Chart data={stackSignups(s)} />}</QueryState>;
}

function Chart({ data }: { data: ReturnType<typeof stackSignups> }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const colours = [theme.colors.primary500, ...chartSeries];
  const colourOf = (i: number, code: string) => (code === OTHER ? theme.colors.neutral.n60 : colours[i % colours.length]!);
  const nameOf = (code: string) => (code === OTHER ? t('console.signups.other') : countryName(code, i18n.language));
  const label = (week: string) => formatBusinessDate(week, 'd MMM', i18n.language);
  // Under the bars Arabic shows the date as numbers (30/11): its month names are wider than a bar's slot (Batch 2,
  // item 10). The full date stays in what a screen reader says.
  const axisLabel = (week: string) => (i18n.language === 'ar' ? formatBusinessDate(week, 'd/M', i18n.language) : label(week));
  const max = Math.max(0, ...data.weeks.map((w) => w.total));
  const step = niceStep(Math.max(1, max) / SECTIONS);
  const plot = width - 40 - spacing.sm - END_SPACE;
  const slot = data.weeks.length ? Math.max(8, Math.min(40, plot / data.weeks.length)) : 0;
  const barWidth = Math.max(6, slot * 0.6);
  const everyNth = slot ? Math.ceil(LABEL_ROOM / slot) : 1;
  const gap = Math.max(2, slot - barWidth);
  const labelWidth = Math.max(barWidth, LABEL_ROOM - gap);
  const summary = data.weeks.map((w) => `${label(w.week)}: ${w.total}`).join(', ');
  return (
    <Card variant="outlined" style={styles.card} testID="console-signups">
      <Text variant="bodyStrong">{t('console.signups.title')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.signups.sub', { n: data.total })}
      </Text>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${t('console.signups.title')}. ${summary}`}
        testID="console-signups-chart"
      >
        {max === 0 ? (
          <Text variant="small" color="textSecondary" style={styles.none}>
            {t('console.signups.none')}
          </Text>
        ) : width > 0 ? (
          <BarChart
            stackData={data.weeks.map((w, i) => ({
              label: i % everyNth === 0 ? axisLabel(w.week) : '',
              // On the bar itself: the chart library does not pass its own labelWidth on to stacked bars.
              labelWidth,
              stacks: w.parts.some((n) => n > 0)
                ? w.parts.flatMap((n, j) => (n > 0 ? [{ value: n, color: colourOf(j, data.series[j]!.code) }] : []))
                : [{ value: 0, color: theme.colors.divider }],
            }))}
            width={width - 40}
            height={160}
            barWidth={barWidth}
            spacing={gap}
            initialSpacing={spacing.sm}
            endSpacing={END_SPACE}
            barBorderRadius={3}
            noOfSections={SECTIONS}
            maxValue={step * SECTIONS}
            stepValue={step}
            yAxisLabelWidth={32}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={theme.colors.gridLine}
            rulesColor={theme.colors.gridLineSoft}
            yAxisTextStyle={{ color: theme.colors.textSecondary, fontSize: 12 }}
            xAxisLabelTextStyle={{ color: theme.colors.textSecondary, fontSize: 12, transform: [{ translateX: (barWidth - labelWidth) / 2 }] }}
            disableScroll
            isAnimated={false}
          />
        ) : (
          <View style={styles.room} />
        )}
      </View>
      {data.series.length > 0 ? (
        <View style={styles.legend} testID="console-signups-legend">
          {data.series.map((x, i) => (
            <View key={x.code} style={styles.key}>
              <View style={[styles.dot, { backgroundColor: colourOf(i, x.code) }]} />
              <Text variant="small">{`${nameOf(x.code)} · ${x.total}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  none: { paddingVertical: spacing.lg, textAlign: 'center' },
  /** The chart's height until the card's width is known. */
  room: { height: 190 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
