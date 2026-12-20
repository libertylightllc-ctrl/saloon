/**
 * Number fields refuse what they can't take and say why; they never change what was typed (Release 3.1, part D; the
 * owner saw 0.8 become 8).
 */
import { fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { PercentField, WholeField } from './fields';

// The phone sheet's animation library does not load under Jest; no sheet is opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

describe('WholeField', () => {
  it('keeps "0.8" as typed, says whole numbers only, and reads as nothing', async () => {
    const onChange = jest.fn();
    const onWrong = jest.fn();
    await renderInApp(
      <WholeField
        label="Points Earned"
        value={1}
        max={1000}
        onChange={onChange}
        onWrong={onWrong}
        testID="points"
      />,
    );
    await fireEvent.changeText(screen.getByTestId('points'), '0.8');
    expect(screen.getByTestId('points').props.value).toBe('0.8');
    expect(screen.getByText('Whole numbers only, for example 1')).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onWrong).toHaveBeenLastCalledWith(true);

    await fireEvent.changeText(screen.getByTestId('points'), '8');
    expect(onChange).toHaveBeenLastCalledWith(8);
    expect(onWrong).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText(/Whole numbers only/)).toBeNull();
  });

  it('says the range for a number outside it, without capping it', async () => {
    const onChange = jest.fn();
    await renderInApp(
      <WholeField
        label="Months"
        value={null}
        min={1}
        max={60}
        onChange={onChange}
        testID="months"
      />,
    );
    await fireEvent.changeText(screen.getByTestId('months'), '75');
    expect(screen.getByTestId('months').props.value).toBe('75');
    expect(screen.getByText('Enter a number from 1 to 60')).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('takes an empty field as nothing, without a message', async () => {
    const onChange = jest.fn();
    const onWrong = jest.fn();
    await renderInApp(
      <WholeField
        label="Minimum Months"
        value={6}
        min={2}
        max={36}
        onChange={onChange}
        onWrong={onWrong}
        testID="min"
      />,
    );
    await fireEvent.changeText(screen.getByTestId('min'), '');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(onWrong).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText(/Enter a number/)).toBeNull();
  });

  it('reports itself fine when it goes away, so a hidden field never keeps Save off', async () => {
    const onWrong = jest.fn();
    const view = await renderInApp(
      <WholeField
        label="Visits A Day"
        value={null}
        min={1}
        max={20}
        onChange={() => undefined}
        onWrong={onWrong}
        testID="daily"
      />,
    );
    await fireEvent.changeText(screen.getByTestId('daily'), '1.5');
    expect(onWrong).toHaveBeenLastCalledWith(true);
    await view.unmount();
    expect(onWrong).toHaveBeenLastCalledWith(false);
  });

  it('follows a value set from outside', async () => {
    const view = await renderInApp(
      <WholeField
        label="Months"
        value={3}
        min={1}
        max={60}
        onChange={() => undefined}
        testID="months"
      />,
    );
    expect(screen.getByTestId('months').props.value).toBe('3');
    await view.rerender(
      <WholeField
        label="Months"
        value={12}
        min={1}
        max={60}
        onChange={() => undefined}
        testID="months"
      />,
    );
    expect(screen.getByTestId('months').props.value).toBe('12');
  });
});

describe('PercentField', () => {
  it('refuses more than 100% and says the range', async () => {
    const onChange = jest.fn();
    await renderInApp(
      <PercentField label="% Off" value={null} onChange={onChange} testID="percent" />,
    );
    await fireEvent.changeText(screen.getByTestId('percent'), '120');
    expect(screen.getByText('Enter a number from 0 to 100')).toBeTruthy();
    expect(onChange).toHaveBeenLastCalledWith(null);
    await fireEvent.changeText(screen.getByTestId('percent'), '12.5');
    expect(onChange).toHaveBeenLastCalledWith(1250);
    expect(screen.queryByText(/Enter a number/)).toBeNull();
  });
});
