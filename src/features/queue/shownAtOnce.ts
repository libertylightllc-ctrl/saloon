/**
 * Check In, Start and the bath and groom steps show at once: the visit is changed on the screen with the tap, and put back
 * if saving fails (A–Z check, 25 Dec 2026). Never for payments.
 */
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';

import type { Appointment } from './api';

export type ShownStep = 'checkIn' | 'start' | 'startBath' | 'bathFinished' | 'startGroom';
const STEPS: readonly string[] = ['checkIn', 'start', 'startBath', 'bathFinished', 'startGroom'];
export const isShownStep = (step: string): step is ShownStep => STEPS.includes(step);

/** The visit as the server will have it (check_in, start_service, start_pet_bath, end_pet_bath, start_pet_groom). `mine`: a stylist's own staff record. */
export function afterStep(a: Appointment, step: ShownStep, at: string, mine: string | null): Appointment {
  if (step === 'checkIn') return { ...a, status: 'waiting', checked_in_at: at };
  if (step === 'bathFinished') return { ...a, bath_ended_at: at };
  if (step === 'startGroom') return { ...a, groom_started_at: at, bath_ended_at: a.bath_ended_at ?? at, employee_id: a.employee_id ?? mine };
  return {
    ...a,
    status: 'in_progress',
    started_at: at,
    checked_in_at: a.checked_in_at ?? at,
    // A stylist who starts a visit nobody has takes it; not one they only bath.
    employee_id: a.employee_id ?? (step === 'start' && a.bather_id !== mine ? mine : null),
    bath_started_at: a.bath_started_at ?? (step === 'startBath' || a.bath_min !== null ? at : null),
  };
}

const isVisit = (row: unknown, id: string): row is Appointment =>
  typeof row === 'object' && row !== null && (row as Appointment).id === id && 'appointment_services' in row;

/** One visit changed wherever it is kept: a day's list, or the visit alone. Everything else stays the same object. */
export function swapVisit(data: unknown, id: string, next: (a: Appointment) => Appointment): unknown {
  if (Array.isArray(data)) return data.some((row) => isVisit(row, id)) ? data.map((row) => (isVisit(row, id) ? next(row) : row)) : data;
  return isVisit(data, id) ? next(data) : data;
}

/** Shows a step at once; what it gives back puts the visit as it was. */
export function useShowAtOnce(branchId: string) {
  const client = useQueryClient();
  const { role, employeeId } = useWorkspace();
  return async (id: string, step: ShownStep): Promise<() => void> => {
    const queryKey = keys.appointments(branchId);
    // A list still loading would bring the old state back over it.
    await client.cancelQueries({ queryKey });
    const at = new Date().toISOString();
    const before: [QueryKey, Appointment][] = [];
    for (const [key, data] of client.getQueriesData<unknown>({ queryKey })) {
      const next = swapVisit(data, id, (a) => {
        before.push([key, a]);
        return afterStep(a, step, at, role === 'staff' ? employeeId : null);
      });
      if (next !== data) client.setQueryData(key, next);
    }
    return () => {
      for (const [key, was] of before) client.setQueryData<unknown>(key, (data: unknown) => swapVisit(data, id, () => was));
    };
  };
}

/** Cancel, No-show: what they make of a visit. */
export const STOPPED = { cancel: 'cancelled', cancelStarted: 'cancelled', noShow: 'no_show' } as const;
const DEPOSIT_AFTER = { refund: 'refunded', forfeit: 'forfeited' } as const;

/**
 * Cancelled (or a no-show) shows the moment it is saved, not only once the list is read again (owner, 2 Jan 2027): the
 * visit, or everyone in its group who has not started. `outcome`: what became of an advance payment.
 */
export function useShowStopped(branchId: string) {
  const client = useQueryClient();
  return (what: { id: string; group?: string }, status: 'cancelled' | 'no_show', outcome?: unknown) => {
    const deposit = DEPOSIT_AFTER[outcome as keyof typeof DEPOSIT_AFTER];
    const stop = (a: Appointment): Appointment => ({ ...a, status, deposit_status: deposit && a.deposit_status === 'held' ? deposit : a.deposit_status });
    const mine = (row: unknown): row is Appointment =>
      typeof row === 'object' && row !== null && 'appointment_services' in row &&
      (what.group ? (row as Appointment).group_id === what.group && ['booked', 'waiting'].includes((row as Appointment).status) : (row as Appointment).id === what.id);
    for (const [key, data] of client.getQueriesData<unknown>({ queryKey: keys.appointments(branchId) })) {
      if (Array.isArray(data) ? data.some(mine) : mine(data))
        client.setQueryData(key, Array.isArray(data) ? data.map((row: unknown) => (mine(row) ? stop(row) : row)) : stop(data as Appointment));
    }
  };
}

/** How long after a tap the next button in the same place is not taken: a double tap on Start never opens checkout. */
export const DOUBLE_TAP_MS = 700;

/** The visits being saved: one tap each, and nothing else on them until it is saved. */
export function useSaving() {
  const taps = useRef(new Map<string, number>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());
  const show = () => setBusy(new Set(taps.current.keys()));
  /** False when this visit is being saved already, or was a moment ago. */
  const begin = useCallback((id: string) => {
    if (taps.current.has(id)) return false;
    taps.current.set(id, Date.now());
    show();
    return true;
  }, []);
  const end = useCallback((id: string) => {
    const left = DOUBLE_TAP_MS - (Date.now() - (taps.current.get(id) ?? 0));
    const done = () => {
      taps.current.delete(id);
      show();
    };
    if (left > 0) setTimeout(done, left);
    else done();
  }, []);
  return { busy, begin, end, saving: (id: string) => taps.current.has(id) };
}
