import { act, fireEvent, screen } from '@testing-library/react-native';

import { spacing } from '@/theme';

import { SlotButtons, slotColumns, TimeSlotGrid } from './DatePickers';
import { renderInApp, warmUpRendering } from './testUtils';

warmUpRendering();

/** The row as wide as four 76-point buttons and the gaps between them. */
const FOUR = 76 * 4 + spacing.sm * 3;

describe('time buttons in an even grid (the owner, 16 Dec 2026)', () => {
  it('four to a row, three when a quarter is too narrow for "12:30 PM" (a 320 px phone)', () => {
    expect(slotColumns(FOUR)).toBe(4);
    expect(slotColumns(FOUR - 1)).toBe(3);
    expect(slotColumns(256)).toBe(3);
    expect(slotColumns(0)).toBe(4); // before the row is measured
  });

  it('every button the same width once the row is measured, the last row too', async () => {
    const times = ['10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30'];
    await renderInApp(<TimeSlotGrid slots={times.map((time) => ({ time, available: time !== '11:00' }))} onChange={() => undefined} />);
    await act(async () => {
      fireEvent(screen.getByTestId('slot-grid'), 'layout', { nativeEvent: { layout: { width: 256, height: 200, x: 0, y: 0 } } });
    });
    // Three columns in 256 points: (256 − 2 gaps) ÷ 3, rounded down.
    const width = Math.floor((256 - spacing.sm * 2) / 3);
    for (const time of times) expect(screen.getByTestId(`slot-${time}`)).toHaveStyle({ width });
  });

  it('a taken time cannot be chosen; a free one can', async () => {
    const onPress = jest.fn();
    await renderInApp(
      <SlotButtons
        items={[
          { key: 'a', label: '10:00 AM', available: false, selected: false, onPress, testID: 'a' },
          { key: 'b', label: '10:30 AM', available: true, selected: true, onPress, testID: 'b' },
        ]}
      />,
    );
    fireEvent.press(screen.getByTestId('a'));
    expect(onPress).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('b'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
