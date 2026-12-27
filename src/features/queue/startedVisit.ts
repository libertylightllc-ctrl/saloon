/**
 * A visit started by mistake (owner's plan, 27 Dec 2026): Put Back and Cancel Visit, for the owner and managers. The database
 * checks the same (put_back_visit, cancel_started_visit); here it decides which buttons show, and what to say when one is missing.
 */
import type { Role } from '@/lib/permissions';

import type { Appointment } from './api';

export interface StartedWays {
  putBack: boolean;
  cancel: boolean;
  /** Why a button is missing, as its message in `errors`. */
  why: 'visit_is_ready' | 'visit_is_done' | 'visit_has_deposit' | null;
}

export function startedWays(
  item: (Pick<Appointment, 'status' | 'sale_id' | 'ready_at' | 'picked_up_at' | 'deposit_status'> & { home_visits: { done_at: string | null } | null }) | null,
  role: Role,
): StartedWays | null {
  if (!item || item.status !== 'in_progress' || item.sale_id || (role !== 'owner' && role !== 'manager')) return null;
  if (item.ready_at || item.picked_up_at) return { putBack: false, cancel: false, why: 'visit_is_ready' };
  if (item.home_visits?.done_at) return { putBack: false, cancel: false, why: 'visit_is_done' };
  if (item.deposit_status === 'held') return { putBack: true, cancel: false, why: 'visit_has_deposit' };
  return { putBack: true, cancel: true, why: null };
}

/** The reason, when the visit was cancelled after it had started; null for every other visit. */
export const cancelledAfterStart = (item: Pick<Appointment, 'status' | 'started_at' | 'cancel_reason'>) =>
  item.status === 'cancelled' && item.started_at ? (item.cancel_reason ?? '') : null;
