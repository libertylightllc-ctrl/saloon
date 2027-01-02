/** Console → "Nightly Copy" (owner, 2 Jan 2027): on, off, paused and failed; the key's last day; the two buttons. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { NightCopy, type NightCopies } from './NightCopy';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) } }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null, SheetModal: () => null }));
jest.mock('./zone', () => ({ useConsoleTime: () => ({ at: (s: string) => `at ${s.slice(0, 10)}` }) }));

const night = (day: string, v: Partial<NightCopies['nights'][number]> = {}) => ({ id: day, started_at: `${day}T01:15:00Z`, state: 'good' as const, by_hand: false, why: null, deleted_at: null, ...v });
const good: NightCopies = {
  on: true,
  paused_until: null,
  key_ends_on: '2099-01-04',
  used_mb: 77,
  warn_mb: 200,
  limit_mb: 500,
  stop_mb: 400,
  peak_mb: 96,
  traffic_mb: 340,
  traffic_limit_mb: 5000,
  stored: 28,
  oldest: '2027-01-05',
  last: { at: '2027-02-01T01:16:00Z', tables: 208, rows: 14121, parts: 3, mb: 2.3, outside: 'told' },
  nights: [night('2027-02-01')],
};
const show = async (v: Partial<NightCopies>) => {
  mockRpc.mockImplementation(async (name: string) => ({ data: name === 'admin_night_copies' ? { ...good, ...v } : name === 'admin_night_now' ? 'paused' : null, error: null }));
  await renderInApp(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <NightCopy />
    </QueryClientProvider>,
  );
  await screen.findByText('Nightly Copy');
};

warmUpRendering();

it('shows the last good copy, what is stored, the space and the key', async () => {
  await show({});
  expect(screen.getByTestId('console-night-last')).toHaveTextContent('Last good copy: at 2027-02-01 · 14,121 rows · 2.3 MB');
  expect(screen.getByText('Every part was read back and is the same.')).toBeTruthy();
  expect(screen.getByText('In the store: 28, the oldest from 5 Jan 2027. Each is deleted after 29 days, at the latest after 30.')).toBeTruthy();
  expect(screen.getByTestId('console-night-space')).toHaveTextContent('Database: 77 of 500 MB');
  expect(screen.getByText('Highest during the last copy: 96 MB. You get an email from 200 MB on. A copy that could pass 400 MB does not start.')).toBeTruthy();
  expect(screen.getByText('Traffic of the copies in 30 days: about 340 of 5,000 MB')).toBeTruthy();
  expect(screen.getByTestId('console-night-key')).toHaveTextContent("Last day of the store's key: 4 Jan 2099");
  expect(screen.queryByText(/Make a new key soon/)).toBeNull();
});

it('before it is switched on: no buttons', async () => {
  await show({ on: false, last: null, stored: 0, oldest: null, key_ends_on: null, nights: [] });
  expect(screen.getByText('Not switched on yet.')).toBeTruthy();
  expect(screen.getByText('No good copy yet.')).toBeTruthy();
  expect(screen.queryByTestId('console-night-now')).toBeNull();
});

it('a failed night says why and is a problem; a deleted copy says so', async () => {
  await show({ nights: [night('2027-02-02', { state: 'failed', why: 'a saved part is not the same' }), night('2027-01-03', { deleted_at: '2027-02-01T01:20:00Z' })] });
  expect(screen.getByText('Problem')).toBeTruthy();
  expect(screen.getByText('a saved part is not the same')).toBeTruthy();
  expect(screen.getByText('Deleted')).toBeTruthy();
});

it('a key that has ended, and a watcher that was not reached', async () => {
  await show({ key_ends_on: '2026-01-01', last: { ...good.last!, outside: 'not_told' } });
  expect(screen.getByText('The key has ended. No copy can be saved.')).toBeTruthy();
  expect(screen.getByText('The watcher outside was not reached.')).toBeTruthy();
});

it('pauses for 3 hours, goes on, and says when a copy by hand did not start', async () => {
  await show({});
  await fireEvent.press(screen.getByTestId('console-night-pause'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('admin_night_pause', { p_hours: 3 }));
  await fireEvent.press(screen.getByTestId('console-night-now'));
  expect(await screen.findByText(/Not started: paused/)).toBeTruthy();
});

it('while paused: until when, and "Go On Now"', async () => {
  await show({ paused_until: '2027-02-02T04:00:00Z' });
  expect(screen.getByTestId('console-night-paused')).toHaveTextContent('Paused until at 2027-02-02. It goes on by itself.');
  await fireEvent.press(screen.getByText('Go On Now'));
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('admin_night_pause', { p_hours: 0 }));
});
