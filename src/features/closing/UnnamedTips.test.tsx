/** Tips without a name in Cash Closing: the owner gives one to someone, others only see them (A–Z check, 25 Dec 2026, point 1). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { UnnamedTips } from './UnnamedTips';

const mockRpc = jest.fn();
let mockRole = 'owner';
const mockPeople = [{ id: 'ali', full_name: 'Ali', active: true }, { id: 'omar', full_name: 'Omar', active: true }, { id: 'sam', full_name: 'Sam', active: false }, { id: 'gone', full_name: 'Former staff member', active: false }];
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? children : null) }));
jest.mock('@/lib/supabase', () => {
  const list = { select: () => list, eq: () => list, order: () => list, then: (done: (x: unknown) => void) => done({ data: mockPeople, error: null }) };
  return { asJson: (x: unknown) => x, supabase: { rpc: async (...a: unknown[]) => mockRpc(...a), from: () => list } };
});
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ business: { id: 'b' }, branch: { id: 'br' }, role: mockRole }) }));

warmUpRendering();
let client: QueryClient;
afterEach(() => client.clear());
const open = async (role: string) => {
  mockRole = role;
  mockRpc.mockReset().mockImplementation((fn: string) => ({
    data: fn === 'unnamed_tips' ? [{ sale_id: 's1', receipt_no: 'R-0007', number: 7, business_date: '2026-12-10', left_minor: 1_500, suggested_id: 'omar' }] : null,
    error: null,
  }));
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await renderInApp(<QueryClientProvider client={client}><UnnamedTips /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('unnamed-tip-R-0007')).toBeTruthy());
};
const press = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));

it('the owner gives it to someone; who did the most is chosen already, also people who have left can be', async () => {
  await open('owner');
  await press('unnamed-choose-R-0007');
  await waitFor(() => expect(screen.getByText('Omar did the most on this sale.')).toBeTruthy());
  expect(screen.getByTestId('name-tip-save')).toHaveTextContent(/^Give .*15\.00 To Omar$/);
  expect(screen.queryByTestId('name-tip-Former staff member')).toBeNull();
  await press('name-tip-Sam');
  await press('name-tip-save');
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('name_sale_tip', { p_sale: 's1', p_employee: 'sam' }));
});

it('anyone else sees them without a button', async () => {
  await open('manager');
  expect(screen.getByText(/The owner can give them to someone/)).toBeTruthy();
  expect(screen.queryByTestId('unnamed-choose-R-0007')).toBeNull();
});
