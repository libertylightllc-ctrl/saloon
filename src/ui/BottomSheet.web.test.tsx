/** The web's bottom sheet (speed project): a plain dialog with the same props as the phone's sheet. */
import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { BottomSheet } from './BottomSheet.web';
import { renderInApp, warmUpRendering } from './testUtils';

warmUpRendering();

describe('BottomSheet on the web', () => {
  it('shows its title and content when open, and the dimmed area (named Close) closes it', async () => {
    const onClose = jest.fn();
    await renderInApp(
      <BottomSheet open onClose={onClose} title="Checkout" snapPoints={['92%']}>
        <Text>Total AED 120.00</Text>
      </BottomSheet>,
    );
    expect(screen.getByRole('header', { name: 'Checkout' })).toBeTruthy();
    expect(screen.getByText('Total AED 120.00')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows nothing while closed', async () => {
    await renderInApp(
      <BottomSheet open={false} onClose={jest.fn()} title="Checkout">
        <Text>Total AED 120.00</Text>
      </BottomSheet>,
    );
    expect(screen.queryByText('Total AED 120.00')).toBeNull();
  });
});
