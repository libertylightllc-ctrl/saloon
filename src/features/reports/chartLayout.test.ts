import { barLayout, labelRoom } from './chartLayout';

/**
 * Where the chart library puts a label (react-native-gifted-charts 1.4: a box from half a gap before the bar, labelWidth
 * + gap wide) once our shift is applied: its left and right edges, measured from the bar's left edge.
 */
function labelEdges(layout: ReturnType<typeof barLayout>) {
  const left = -layout.gap / 2 + layout.shift;
  return {
    left,
    right: left + layout.labelWidth + layout.gap,
    centre: left + (layout.labelWidth + layout.gap) / 2,
  };
}

describe('report chart bars and labels (small fixes, 17 Dec 2026)', () => {
  // The chart area of a report card on a 390 px and a 320 px phone (card width − axis − first and end space).
  const PLOT_390 = 254;
  const PLOT_320 = 184;

  it.each([
    ['2 people at 390 px', PLOT_390, 2],
    ['4 VAT kinds at 390 px', PLOT_390, 4],
    ['a 31-day month at 390 px', PLOT_390, 31],
    ['a 31-day month at 320 px', PLOT_320, 31],
    ['one bar', PLOT_320, 1],
  ])('%s: every label sits centred under its bar', (_name, plot, count) => {
    const layout = barLayout(plot, count);
    expect(labelEdges(layout).centre).toBeCloseTo(layout.barWidth / 2, 6);
  });

  it('a few bars spread out, so long names have a box each and do not run into the next', () => {
    const layout = barLayout(PLOT_390, 2);
    expect(layout.slot).toBe(96);
    expect(layout.barWidth).toBe(22);
    // Each label's box is as wide as its share of the chart: side by side, never overlapping.
    expect(layout.labelWidth + layout.gap).toBe(layout.slot);
    expect(labelEdges(layout).right).toBeLessThanOrEqual(layout.slot - layout.gap / 2);
  });

  it('a 31-day month still fits the card, and the last day ("31") is not cut at the edge', () => {
    const layout = barLayout(PLOT_320, 31);
    expect(layout.slot * 31).toBeLessThanOrEqual(PLOT_320 + 0.001);
    expect(layout.labelWidth + layout.gap).toBe(26);
    // The end space after the last bar is 16 px; the label may reach into it but not past it.
    expect(labelEdges(layout).right).toBeLessThanOrEqual(layout.barWidth + 16);
  });

  it('dates with a month: only as many as have room, each in a box wide enough for its words', () => {
    const labels = Array.from({ length: 28 }, (_, i) => `${i + 1} Dec`);
    const layout = barLayout(PLOT_320, 28, labelRoom(labels));
    expect(labelRoom(labels)).toBe(36);
    expect(layout.labelWidth + layout.gap).toBeGreaterThanOrEqual(36);
    expect(layout.slot * layout.everyNth).toBeGreaterThanOrEqual(36);
    expect(labelEdges(layout).centre).toBeCloseTo(layout.barWidth / 2, 6);
  });

  it('no bars, nothing to lay out', () => {
    expect(barLayout(PLOT_390, 0).slot).toBe(0);
  });
});
