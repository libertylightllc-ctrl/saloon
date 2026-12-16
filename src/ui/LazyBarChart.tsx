/**
 * The bar chart, loaded when a chart is first shown (speed project, 13 Dec 2026). The reports and the console both
 * draw bar charts; if each imported the chart library itself, the web build would put it in the download every page
 * shares. Both use this one on-demand loader instead, so the library sits in a file of its own.
 *
 * A chart reads left to right in Arabic and Urdu too (17 Dec 2026): mirrored with the page, its bars started at the
 * right edge and covered the scale numbers. Only the chart is kept left to right; its labels stay in their language.
 */
import { lazy, Suspense, type ComponentProps } from 'react';
import { View } from 'react-native';
import type { BarChart as GiftedBarChart } from 'react-native-gifted-charts';

import { DirectionView } from '@/theme/direction';

const Chart = lazy(() => import('./charts/barChart').then((m) => ({ default: m.BarChart })));

export type BarChartProps = ComponentProps<typeof GiftedBarChart>;

/** While the library loads, a blank of about the chart's height keeps the page from jumping. */
export function BarChart(props: BarChartProps) {
  return (
    <DirectionView direction="ltr">
      <Suspense fallback={<View style={{ height: (props.height ?? 200) + 40 }} />}>
        <Chart {...props} />
      </Suspense>
    </DirectionView>
  );
}
