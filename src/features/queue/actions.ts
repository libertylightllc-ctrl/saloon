import { nextStep } from '@/features/home/visitSteps';

import type { Appointment } from './api';

/** A home visit (Release 4) goes On My Way → Arrived instead of Check In → Start, and may be Done before it is paid. */
export type HomeAction = 'on_my_way' | 'arrived' | 'done';
/** A pet (Release 6) is Ready For Pick-up and then Picked Up, before or after it is paid. */
export type PetAction = 'ready' | 'pickedUp';
/** A pet with a bather and a groomer (Release 6B): the bath, then the groom. */
export type PairAction = 'startBath' | 'bathFinished' | 'startGroom';
export type RowAction = 'checkIn' | 'start' | 'complete' | HomeAction | PetAction | PairAction;

export const isHomeAction = (action: RowAction): action is HomeAction =>
  action === 'on_my_way' || action === 'arrived' || action === 'done';
export const isPairAction = (action: RowAction): action is PairAction =>
  action === 'startBath' || action === 'bathFinished' || action === 'startGroom';

/** The button's words. */
export const actionText = (action: RowAction) =>
  action === 'ready' || action === 'pickedUp' || isPairAction(action) ? (`pets.steps.${action}` as const) : (`queue.actions.${action}` as const);

/** Complete opens checkout, so it is offered only to people who can take payment. */
export function primaryAction(
  status: Appointment['status'],
  canSell = true,
  home: { on_my_way_at: string | null; done_at: string | null } | null = null,
  pet: { ready_at: string | null; picked_up_at: string | null; pair?: PairStep | null } | null = null,
): RowAction | null {
  if (home) {
    if (status === 'in_progress' && canSell) return 'complete';
    return nextStep({ status, ...home });
  }
  // The bath and the groom each have their own step; a groomer or bather gets only the buttons that are theirs.
  if (pet?.pair && !pet.ready_at && !pet.picked_up_at) return pet.pair.mine ? pet.pair.step : null;
  if (pet && (status === 'in_progress' || status === 'completed') && !pet.picked_up_at) {
    if (!pet.ready_at) return 'ready';
    if (status === 'completed' || !canSell) return 'pickedUp';
  }
  if (status === 'booked') return 'checkIn';
  if (status === 'waiting') return 'start';
  if (status === 'in_progress') return canSell ? 'complete' : null;
  return null;
}

/** Who may take this visit's payment: Quick Sale's people, and a stylist at their own home visit when allowed. */
export const takesPayment = (
  item: Pick<Appointment, 'employee_id' | 'home_visits'>,
  who: { sells: boolean; staff: boolean; myEmployeeId: string | null; staffHomePay: boolean },
) =>
  who.sells ||
  (who.staff &&
    who.staffHomePay &&
    item.home_visits !== null &&
    who.myEmployeeId !== null &&
    item.employee_id === who.myEmployeeId);

export interface PairStep {
  step: PairAction;
  /** This login may tap it. */
  mine: boolean;
}
type PairOf = Pick<Appointment, 'status' | 'employee_id' | 'bather_id' | 'bath_min' | 'bath_started_at' | 'bath_ended_at' | 'groom_started_at'>;

/**
 * Where a pet with a bather and a groomer is, and whether this login may take the next step: the front desk any, the
 * bather their bath, the groomer their groom (start_pet_bath, end_pet_bath and start_pet_groom check the same).
 */
export function pairStep(a: PairOf, me: { staff: boolean; employeeId: string | null }): PairStep | null {
  const is = (id: string | null) => !me.staff || (id !== null && id === me.employeeId);
  if (a.status === 'waiting' && a.bath_min !== null && !a.bath_started_at) return { step: 'startBath', mine: is(a.bather_id) };
  if (a.status !== 'in_progress' || !a.bath_started_at || a.groom_started_at) return null;
  if (!a.bath_ended_at) return { step: 'bathFinished', mine: is(a.bather_id) || is(a.employee_id) };
  return { step: 'startGroom', mine: a.employee_id === null || is(a.employee_id) };
}

/** What primaryAction needs to know about the visit's pet; null for everyone else. */
export const petOf = (item: PairOf & Pick<Appointment, 'pet_id' | 'ready_at' | 'picked_up_at'>, me: { staff: boolean; employeeId: string | null }) =>
  item.pet_id ? { ready_at: item.ready_at, picked_up_at: item.picked_up_at, pair: pairStep(item, me) } : null;

/** Whose list a visit is on: the person who does it, and who baths it (Release 6B). */
export const isWith = (item: Pick<Appointment, 'employee_id' | 'bather_id'>, employeeId: string | null) =>
  employeeId !== null && (item.employee_id === employeeId || item.bather_id === employeeId);
