import { nextStep } from '@/features/home/visitSteps';

import type { Appointment } from './api';

/** A home visit (Release 4) goes On My Way → Arrived instead of Check In → Start, and may be Done before it is paid. */
export type HomeAction = 'on_my_way' | 'arrived' | 'done';
/** A pet (Release 6) is Ready For Pick-up and then Picked Up, before or after it is paid. */
export type PetAction = 'ready' | 'pickedUp';
export type RowAction = 'checkIn' | 'start' | 'complete' | HomeAction | PetAction;

export const isHomeAction = (action: RowAction): action is HomeAction =>
  action === 'on_my_way' || action === 'arrived' || action === 'done';

/** Complete opens checkout, so it is offered only to people who can take payment. */
export function primaryAction(
  status: Appointment['status'],
  canSell = true,
  home: { on_my_way_at: string | null; done_at: string | null } | null = null,
  pet: { ready_at: string | null; picked_up_at: string | null } | null = null,
): RowAction | null {
  if (home) {
    if (status === 'in_progress' && canSell) return 'complete';
    return nextStep({ status, ...home });
  }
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

/** What primaryAction needs to know about the visit's pet; null for everyone else. */
export const petOf = (item: Pick<Appointment, 'pet_id' | 'ready_at' | 'picked_up_at'>) =>
  item.pet_id ? { ready_at: item.ready_at, picked_up_at: item.picked_up_at } : null;
