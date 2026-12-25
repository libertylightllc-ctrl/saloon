/** An old tip the owner gave to someone: Change Tip on the sale moves it, for the owner only (owner, 26 Dec 2026). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SaleTip } from './SaleTip';

const mockRpc = jest.fn();
let mockRole = 'owner';
const mockPeople = [{ id: 'ali', full_name: 'Ali', active: true }, { id: 'omar', full_name: 'Omar', active: true }];
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? children : null) }));
jest.mock('@/lib/supabase', () => {
  const list = { select: () => list, eq: () => list, order: () => list, then: (done: (x: unknown) => void) => done({ data: mockPeople, error: null }) };
  return { asJson: (x: unknown) => x, supabase: { rpc: async (...a: unknown[]) => mockRpc(...a), from: () => list } };
});
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ business: { id: 'b' }, branch: { id: 'br' }, role: mockRole }) }));

const sale = {
  id: 's1', branch_id: 'br', receipt_no: 'R-0007', number: 7, business_date: '2026-12-10', employee_id: null,
  tip_minor: 1_500, tip_employee_id: 'omar', tip_bather_id: null, tip_bather_minor: 0, tip_given_at: '2026-12-26T06:00:00Z' as string | null,
  tip_person: { full_name: 'Omar' }, sale_lines: [{ employee_id: null, employees: null }], refunds: [],
};
warmUpRendering();
let client: QueryClient;
afterEach(() => client.clear());
const open = async (role: string, given = sale.tip_given_at) => {
  mockRole = role;
  mockRpc.mockReset().mockReturnValue({ data: null, error: null });
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  await renderInApp(<QueryClientProvider client={client}><SaleTip sale={{ ...sale, tip_given_at: given }} /></QueryClientProvider>);
  expect(screen.getByTestId('sale-tip-people')).toHaveTextContent(/Omar .*15\.00$/);
};
const press = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));

it('the owner moves it to someone else; who has it now is said and not offered again', async () => {
  await open('owner');
  await press('sale-change-tip');
  await waitFor(() => expect(screen.getByTestId('name-tip-now')).toHaveTextContent('Tip for: Omar'));
  expect(screen.queryByTestId('name-tip-Omar')).toBeNull();
  expect(screen.getByText(/until it is paid out/)).toBeTruthy();
  await press('name-tip-Ali');
  await press('name-tip-save');
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('name_sale_tip', { p_sale: 's1', p_employee: 'ali' }));
});

it('once paid out, the reason is shown', async () => {
  await open('owner');
  mockRpc.mockReturnValue({ data: null, error: { code: '22023', message: 'tip_paid_out' } });
  await press('sale-change-tip');
  await waitFor(() => expect(screen.getByTestId('name-tip-Ali')).toBeTruthy());
  await press('name-tip-Ali');
  await press('name-tip-save');
  await waitFor(() => expect(screen.getByText('This tip was already paid out, so it can\u2019t be changed.')).toBeTruthy());
});

it('not for a manager, nor a tip that had its name from the sale', async () => {
  await open('manager');
  expect(screen.queryByTestId('sale-change-tip')).toBeNull();
  await open('owner', null);
  expect(screen.queryByTestId('sale-change-tip')).toBeNull();
});
