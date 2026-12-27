/** The phone apps' first page (on the web the website takes its place; the browser tests cannot see this one). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import Welcome from '../../../app/(auth)/welcome';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

const mockPush = jest.fn();
const mockSetType = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), Link: () => null }));
jest.mock('@/features/auth/salonType', () => ({ useSalonType: () => ({ salonType: null, loaded: true, setSalonType: mockSetType }) }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('shows what the app does; a salon type picked opens the sign-in, and the sign-up from "create"', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false, gcTime: 0 } } });
  await renderInApp(
    <QueryClientProvider client={client}>
      <Welcome />
    </QueryClientProvider>,
  );
  expect(screen.getByTestId('landing-create')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByTestId('welcome-ladies')));
  expect(mockSetType).toHaveBeenLastCalledWith('ladies');
  expect(mockPush).toHaveBeenLastCalledWith('/sign-in');
  await act(async () => fireEvent.press(screen.getByTestId('landing-create')));
  await act(async () => fireEvent.press(screen.getByTestId('welcome-gents')));
  expect(mockPush).toHaveBeenLastCalledWith('/sign-up');
});
