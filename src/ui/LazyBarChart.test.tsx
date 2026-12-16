import { screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { i18n } from '@/lib/i18n';
import { DirectionView } from '@/theme/direction';

import { BarChart } from './LazyBarChart';
import { renderInApp, warmUpRendering } from './testUtils';

// The chart library itself is not drawn here (Jest cannot load it on demand): a stand-in takes its place, so the
// test sees only where the shared loader puts the chart.
jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  const { View: Box } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...actual, lazy: () => () => actual.createElement(Box, { testID: 'gifted-chart' }) };
});

warmUpRendering();

/** The nearest box above the chart that sets a direction, and the direction it sets. */
function directionAround(testID: string): string | undefined {
  let node = screen.getByTestId(testID).parent;
  while (node) {
    const props = node.props as { style?: StyleProp<ViewStyle>; dir?: string };
    const own = StyleSheet.flatten(props.style)?.direction ?? props.dir;
    if (own) return own;
    node = node.parent;
  }
  return undefined;
}

describe('bar charts read left to right in every language (small fixes, 17 Dec 2026)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each(['ar', 'ur'])('on a right-to-left page (%s) the chart is not mirrored, so its bars never cover the scale numbers', async (lang) => {
    await i18n.changeLanguage(lang);
    await renderInApp(
      <DirectionView direction="rtl">
        <BarChart data={[{ value: 3, label: 'أ' }]} height={160} />
      </DirectionView>,
    );
    expect(await screen.findByTestId('gifted-chart')).toBeTruthy();
    expect(directionAround('gifted-chart')).toBe('ltr');
  });

  it('in English nothing changes', async () => {
    await renderInApp(<BarChart data={[{ value: 3, label: 'A' }]} height={160} />);
    expect(await screen.findByTestId('gifted-chart')).toBeTruthy();
    expect(directionAround('gifted-chart')).toBe('ltr');
  });
});
