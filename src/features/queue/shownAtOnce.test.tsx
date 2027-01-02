/** Check In and Start show with the tap, are put back when saving fails, and take one tap (A–Z check, 25 Dec 2026, point 8). */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useQueueAction, type Appointment } from './api';
import { afterStep, DOUBLE_TAP_MS, isShownStep, swapVisit, useSaving } from './shownAtOnce';

let mockAnswer: { data: unknown; error: { message: string } | null } = { data: null, error: null };
let mockGo: () => void = () => undefined;
let mockRole = 'cashier';
const mockRpc = jest.fn(() => new Promise((done) => { mockGo = () => done(mockAnswer); }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...(a as [])) }, asJson: (x: unknown) => x }));
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ role: mockRole, employeeId: 'me' }) }));

const visit = (over: Partial<Appointment> = {}) =>
  ({ id: 'v1', status: 'waiting', checked_in_at: '2026-12-25T08:00:00Z', started_at: null, employee_id: null, bather_id: null, bath_min: null,
    bath_started_at: null, bath_ended_at: null, groom_started_at: null, appointment_services: [], ...over }) as unknown as Appointment;
const AT = '2026-12-25T09:00:00Z';
const pause = () => new Promise((r) => setTimeout(r, 20));

describe('what a step will do', () => {
  it('checks in and starts as the server does', () => {
    expect(afterStep(visit({ status: 'booked', checked_in_at: null }), 'checkIn', AT, null)).toMatchObject({ status: 'waiting', checked_in_at: AT });
    expect(afterStep(visit(), 'start', AT, null)).toMatchObject({ status: 'in_progress', started_at: AT, checked_in_at: '2026-12-25T08:00:00Z', employee_id: null, bath_started_at: null });
    // A stylist takes a visit nobody has, not one somebody has or that they only bath.
    expect(afterStep(visit(), 'start', AT, 'me').employee_id).toBe('me');
    expect(afterStep(visit({ employee_id: 'other' }), 'start', AT, 'me').employee_id).toBe('other');
    expect(afterStep(visit({ bather_id: 'me', bath_min: 30 }), 'start', AT, 'me')).toMatchObject({ employee_id: null, bath_started_at: AT });
  });

  it('follows a pet through its bath and groom', () => {
    const bath = afterStep(visit({ employee_id: 'g', bather_id: 'b', bath_min: 30 }), 'startBath', AT, null);
    expect(bath).toMatchObject({ status: 'in_progress', bath_started_at: AT, bath_ended_at: null, groom_started_at: null });
    const done = afterStep(bath, 'bathFinished', AT, null);
    expect(done).toMatchObject({ status: 'in_progress', bath_ended_at: AT, groom_started_at: null });
    expect(afterStep(done, 'startGroom', '2026-12-25T09:40:00Z', null)).toMatchObject({ bath_ended_at: AT, groom_started_at: '2026-12-25T09:40:00Z' });
  });

  it('changes one visit only, and no other kind of list', () => {
    const other = visit({ id: 'v2' });
    const list = [visit(), other];
    const now = swapVisit(list, 'v1', (a) => ({ ...a, status: 'in_progress' })) as Appointment[];
    expect(now.map((a) => a.status)).toEqual(['in_progress', 'waiting']);
    expect(now[1]).toBe(other);
    expect(swapVisit(visit(), 'v1', (a) => ({ ...a, status: 'in_progress' }))).toMatchObject({ status: 'in_progress' });
    for (const same of [[other], [{ id: 'v1', starts: 1 }], { id: 'v1' }, undefined, null]) expect(swapVisit(same, 'v1', () => visit({ status: 'cancelled' }))).toBe(same);
    expect(['complete', 'ready', 'pickedUp', 'cancel', 'noShow'].some(isShownStep)).toBe(false);
  });
});

describe('Start', () => {
  const key = ['appointments', 'br', '2026-12-25', '2026-12-25'];
  let client: QueryClient;
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const status = () => (client.getQueryData(key) as Appointment[]).map((a) => a.status);
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity }, queries: { gcTime: Infinity } } });
    client.setQueryData(key, [visit(), visit({ id: 'v2', status: 'booked' })]);
    client.setQueryData(['appointments', 'br', 'one', 'v1'], visit());
    mockAnswer = { data: null, error: null };
    mockRole = 'cashier';
    mockRpc.mockClear();
  });

  it('shows before the server answers', async () => {
    const { result } = await renderHook(() => useQueueAction('br'), { wrapper });
    await act(async () => { result.current.mutate({ action: 'start', id: 'v1' }); await pause(); });
    expect(status()).toEqual(['in_progress', 'booked']);
    expect(client.getQueryData(['appointments', 'br', 'one', 'v1'])).toMatchObject({ status: 'in_progress' });
    expect(mockRpc).toHaveBeenCalledWith('start_service', { p_id: 'v1' });
    await act(async () => { mockGo(); await pause(); });
    expect(status()).toEqual(['in_progress', 'booked']);
  });

  it('is put back when it could not be saved, and only that visit', async () => {
    mockAnswer = { data: null, error: { message: 'not_allowed' } };
    const { result } = await renderHook(() => useQueueAction('br'), { wrapper });
    await act(async () => { result.current.mutate({ action: 'start', id: 'v1' }); await pause(); });
    // Somebody else's visit changed meanwhile: it stays changed.
    await act(async () => { client.setQueryData(key, (all: Appointment[] | undefined) => all?.map((a) => (a.id === 'v2' ? { ...a, status: 'waiting' as const } : a))); });
    await act(async () => { mockGo(); await pause(); });
    expect(status()).toEqual(['waiting', 'waiting']);
    expect(client.getQueryData(['appointments', 'br', 'one', 'v1'])).toMatchObject({ status: 'waiting', started_at: null });
    expect(result.current.error).toBeTruthy();
  });

  it('a cancel or a no-show waits for the server, then shows at once, before the list is read again', async () => {
    const { result } = await renderHook(() => useQueueAction('br'), { wrapper });
    await act(async () => { result.current.mutate({ action: 'noShow', id: 'v2' }); await pause(); });
    expect(status()).toEqual(['waiting', 'booked']);
    expect(result.current.isPending).toBe(true);
    await act(async () => { mockGo(); await pause(); });
    expect(status()).toEqual(['waiting', 'no_show']);

    client.setQueryData(key, [visit(), visit({ id: 'v2', status: 'booked', deposit_status: 'held' })]);
    mockAnswer = { data: 'refund', error: null };
    await act(async () => { result.current.mutate({ action: 'cancel', id: 'v2', reason: 'Ill' }); await pause(); });
    expect(status()).toEqual(['waiting', 'booked']);
    await act(async () => { mockGo(); await pause(); });
    expect(client.getQueryData(key)).toMatchObject([{ status: 'waiting' }, { status: 'cancelled', deposit_status: 'refunded' }]);
  });

  it('a whole group: everyone who has not started, nobody else', async () => {
    client.setQueryData(key, [visit({ group_id: 'g' }), visit({ id: 'v2', status: 'booked', group_id: 'g' }), visit({ id: 'v3', status: 'in_progress', group_id: 'g' }), visit({ id: 'v4' })]);
    const { result } = await renderHook(() => useQueueAction('br'), { wrapper });
    await act(async () => { result.current.mutate({ action: 'cancel', id: 'v1', group: 'g', reason: 'Ill' }); await pause(); mockGo(); await pause(); });
    expect(status()).toEqual(['cancelled', 'cancelled', 'in_progress', 'waiting']);
  });

  it('a cancel that could not be saved changes nothing', async () => {
    mockAnswer = { data: null, error: { message: 'not_allowed' } };
    const { result } = await renderHook(() => useQueueAction('br'), { wrapper });
    await act(async () => { result.current.mutate({ action: 'cancel', id: 'v2', reason: 'Ill' }); await pause(); mockGo(); await pause(); });
    expect(status()).toEqual(['waiting', 'booked']);
  });
});

describe('one tap', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a second tap does nothing until it is saved, nor straight after; other visits go on', async () => {
    const { result } = await renderHook(() => useSaving());
    let first = false, second = true, other = false;
    await act(async () => {
      first = result.current.begin('v1');
      second = result.current.begin('v1');
      other = result.current.begin('v2');
    });
    expect([first, second, other]).toEqual([true, false, true]);
    expect([...result.current.busy]).toEqual(['v1', 'v2']);
    // Saved very fast: the button has changed under the finger, so it still waits a moment.
    await act(async () => { result.current.end('v1'); });
    expect(result.current.saving('v1')).toBe(true);
    await act(async () => { jest.advanceTimersByTime(DOUBLE_TAP_MS); });
    expect(result.current.saving('v1')).toBe(false);
    expect([...result.current.busy]).toEqual(['v2']);
    await act(async () => { result.current.end('v2'); });
    expect(result.current.busy.size).toBe(0);
  });
});
