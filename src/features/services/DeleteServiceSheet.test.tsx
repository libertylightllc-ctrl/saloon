/**
 * Delete Service (Release 3.1 F, owner's choice 6): it asks first; a service the database says is in use (sold, booked,
 * or in a package, membership or recipe) can't be deleted, and the sheet offers Archive instead.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import type { Service } from '@/features/catalog/api';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { DeleteServiceSheet, ServiceEndActions } from './DeleteServiceSheet';

const mockMutate = jest.fn();
let mockError: Error | null = null;
jest.mock('@/ui/BottomSheet', () => ({
  BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? children : null,
}));
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ business: { id: 'b-1' } }) }));
jest.mock('@/features/catalog/api', () => ({
  useDeleteService: () => ({
    mutate: mockMutate,
    isPending: false,
    isError: mockError !== null,
    error: mockError,
    reset: () => undefined,
  }),
}));

const service = { id: 'svc-1', name: 'Beard Trim', status: 'active' } as Service;

warmUpRendering();

beforeEach(() => {
  mockMutate.mockReset();
  mockError = null;
});

const open = (props: Partial<Parameters<typeof DeleteServiceSheet>[0]> = {}) =>
  renderInApp(
    <DeleteServiceSheet
      service={service}
      open
      onClose={jest.fn()}
      onDeleted={jest.fn()}
      onArchive={jest.fn()}
      archiving={false}
      {...props}
    />,
  );

it('asks first, then deletes the service', async () => {
  await open();
  expect(
    screen.getByText('This service was never sold or booked. It will be deleted completely.'),
  ).toBeTruthy();
  expect(screen.queryByTestId('service-delete-archive')).toBeNull();
  fireEvent.press(screen.getByTestId('service-delete-confirm'));
  expect(mockMutate).toHaveBeenCalledWith('svc-1', expect.anything());
});

it('says why a service in use cannot be deleted and offers Archive', async () => {
  mockError = new Error('service_in_use');
  const onArchive = jest.fn();
  await open({ onArchive });
  expect(screen.getByText(/so it can't be deleted\. Archive it instead/)).toBeTruthy();
  expect(screen.queryByTestId('service-delete-confirm')).toBeNull();
  fireEvent.press(screen.getByTestId('service-delete-archive'));
  expect(onArchive).toHaveBeenCalled();
});

it('offers no Archive for a service already archived', async () => {
  mockError = new Error('service_in_use');
  await open({ service: { ...service, status: 'archived' } });
  expect(screen.getByText(/so it can't be deleted/)).toBeTruthy();
  expect(screen.queryByTestId('service-delete-archive')).toBeNull();
  expect(screen.getByTestId('service-delete-cancel')).toBeTruthy();
});

it('shows any other failure and lets the owner try again', async () => {
  mockError = new Error('not_allowed');
  await open();
  expect(
    screen.getByText('This service was never sold or booked. It will be deleted completely.'),
  ).toBeTruthy();
  expect(screen.getByText('Your role cannot do this. Ask the owner.')).toBeTruthy();
  expect(screen.getByTestId('service-delete-confirm')).toBeTruthy();
});

it('keeps the sheet open for the service after it has left the list (so the delete can finish)', async () => {
  const props = { saving: false, onToggleArchive: jest.fn(), onDeleted: jest.fn() };
  const view = await renderInApp(<ServiceEndActions service={service} {...props} />);
  expect(screen.getByText('Archive Service')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('service-delete')));
  expect(screen.getByTestId('service-delete-confirm')).toBeTruthy();
  await act(async () => view.rerender(<ServiceEndActions service={undefined} {...props} />));
  expect(screen.queryByTestId('service-delete')).toBeNull();
  expect(screen.getByTestId('service-delete-confirm')).toBeTruthy();
});
