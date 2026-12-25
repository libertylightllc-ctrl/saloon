/** One list to choose services from, in groups and with a search box when it is long (A–Z check, 25 Dec 2026, point 6). */
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { ServiceChoices, type ServiceChoicesProps } from './ServiceChoices';

// The phone sheet's animation library does not load under Jest; no sheet is opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

const categories = [{ id: 'c1', name: 'Hair' }, { id: 'c2', name: 'Beard' }, { id: 'c3', name: 'Empty' }];
const one = (name: string, category_id: string | null, minutes: number | null = 30) => ({ id: name, name, category_id, price: 5000, minutes });
const few = [one('Skin Fade', 'c1'), one('Beard Trim', 'c2'), one('Hot Towel', null)];
const many = [...few, ...['Buzz Cut', 'Kids Cut', 'Long Cut', 'Wash', 'Colour', 'Perm'].map((n) => one(n, 'c1'))];

function Host(props: Partial<ServiceChoicesProps>) {
  const [picked, setPicked] = useState<string[]>([]);
  const onToggle = (id: string) => setPicked((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]));
  return <ServiceChoices services={few} categories={categories} picked={picked} onToggle={onToggle} currency="AED" testID="pick" {...props} />;
}
const headings = () => screen.getAllByRole('header').map((h) => h.props.children as string);

warmUpRendering();

it('shows the services in their groups, those without one last, and no search box for a short list', async () => {
  await renderInApp(<Host />);
  expect(headings()).toEqual(['Hair', 'Beard', 'Other Services']);
  expect(screen.getByText('Skin Fade · AED 50.00')).toBeTruthy();
  expect(screen.queryByTestId('pick-search')).toBeNull();
});

it('has no heading when nothing has a group', async () => {
  await renderInApp(<Host services={[one('Hot Towel', null)]} />);
  expect(screen.queryAllByRole('header')).toEqual([]);
  expect(screen.getByTestId('pick-Hot Towel')).toBeTruthy();
});

it('finds a service in a long list, and keeps a chosen one on the screen', async () => {
  await renderInApp(<Host services={many} />);
  await fireEvent.press(screen.getByTestId('pick-Beard Trim'));
  await fireEvent.changeText(screen.getByTestId('pick-search'), 'cut');
  expect(headings()).toEqual(['Hair']);
  expect(screen.queryByTestId('pick-Skin Fade')).toBeNull();
  expect(screen.getByTestId('pick-Buzz Cut')).toBeTruthy();
  // Still there to be taken off again.
  await fireEvent.press(screen.getByTestId('pick-Beard Trim'));
  expect(screen.queryByTestId('pick-Beard Trim')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('pick-search'), 'xyz');
  expect(screen.getByText('No service matches “xyz”.')).toBeTruthy();
});

it('is a list with ticks and minutes on the public page', async () => {
  await renderInApp(<Host look="rows" />);
  expect(screen.getAllByText('30 min')).toHaveLength(3);
  const row = screen.getByTestId('pick-Beard Trim');
  expect(row.props['aria-checked'] ?? row.props.accessibilityState?.checked).toBe(false);
  await fireEvent.press(row);
  const now = screen.getByTestId('pick-Beard Trim');
  expect(now.props['aria-checked'] ?? now.props.accessibilityState?.checked).toBe(true);
});
