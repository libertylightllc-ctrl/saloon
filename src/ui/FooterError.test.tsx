/** In a form with a fixed button, what went wrong shows over that button, never under it (owner, 2 Jan 2027). */
import { fireEvent, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, FormError, Screen, Text } from '@/ui';
import { renderInApp } from '@/ui/testUtils';

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

function Form({ fixed = true }: { fixed?: boolean }) {
  const [error, setError] = useState<unknown>(null);
  const button = (
    <View testID="bar">
      <Button label="Save" onPress={() => setError(error ? null : { message: 'not_allowed' })} testID="save" />
    </View>
  );
  return (
    <Screen footer={fixed ? button : undefined}>
      <View testID="body">
        <Text>A long form</Text>
        <FormError error={error} />
        {fixed ? null : button}
      </View>
    </Screen>
  );
}

it('shows once, outside the scrolling form, and goes when the error goes', async () => {
  await renderInApp(<Form />);
  expect(screen.queryByTestId('form-error')).toBeNull();
  await fireEvent.press(screen.getByTestId('save'));
  expect(screen.getAllByTestId('form-error')).toHaveLength(1);
  expect(within(screen.getByTestId('body')).queryByTestId('form-error')).toBeNull();
  await fireEvent.press(screen.getByTestId('save'));
  expect(screen.queryByTestId('form-error')).toBeNull();
});

it('without a fixed button it stays where the form puts it', async () => {
  await renderInApp(<Form fixed={false} />);
  await fireEvent.press(screen.getByTestId('save'));
  expect(within(screen.getByTestId('body')).getByTestId('form-error')).toBeTruthy();
});
