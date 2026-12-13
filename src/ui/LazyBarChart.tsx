/**
 * The bar chart, loaded when a chart is first shown (speed project, 13 Dec 2026). The reports and the console both
 * draw bar charts; if each imported the chart library itself, the web build would put it in the download every page
 * shares. Both use this one on-demand loader instead, so the library sits in a file of its own.
 */
import { lazy, Suspense, type ComponentProps } from 'react';
import { View } from 'react-native';
import type { BarChart as GiftedBarChart } from 'react-native-gifted-charts';

const Chart = lazy(() => import('./charts/barChart').then((m) => ({ default: m.BarChart })));

export type BarChartProps = ComponentProps<typeof GiftedBarChart>;

/** While the library loads, a blank of about the chart's height keeps the page from jumping. */
export function BarChart(props: BarChartProps) {
  return (
    <Suspense fallback={<View style={{ height: (props.height ?? 200) + 40 }} />}>
      <Chart {...props} />
    </Suspense>
  );
}
