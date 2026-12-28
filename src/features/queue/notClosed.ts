/**
 * Visits from earlier days that nobody finished (owner's answer, 28 Dec 2026): "Not Closed", from the next day on. Nothing
 * closes them by itself and nothing counts them as a no-show; here it decides who gets which button. A walk-in was in the
 * salon, so it is never a no-show: it "Left".
 */
import type { BusinessDate } from '@/lib/dates';
import { can, type Role } from '@/lib/permissions';

import type { Appointment } from './api';
import { startedWays } from './startedVisit';
import { isRequest } from './visitServices';

export const OPEN_STATUSES = ['booked', 'waiting', 'in_progress'] as const;

type Visit = Pick<Appointment, 'status' | 'business_date' | 'approval'>;

export const isNotClosed = (item: Visit, today: BusinessDate): boolean =>
  item.business_date < today && (OPEN_STATUSES as readonly string[]).includes(item.status) && !isRequest(item);

export type CloseWay = 'bill' | 'noBill' | 'noShow' | 'cancel' | 'cancelStarted' | 'left';

/** Completed, No Bill, and undoing a no-show on a later day: the owner and managers. */
export const mayCloseLater = (role: Role): boolean => role === 'owner' || role === 'manager';

/** The buttons for this login, the bill first; none for someone who may not close it. */
export function closeWays(
  item: Parameters<typeof startedWays>[0] & Pick<Appointment, 'source' | 'employee_id' | 'bather_id' | 'deposit_status'>,
  who: { role: Role; employeeId: string | null; takesPayment: boolean },
): CloseWay[] {
  // A stylist: only their own, and only when they take payments.
  if (who.role === 'staff' && (!who.employeeId || ![item.employee_id, item.bather_id].includes(who.employeeId))) return [];
  const ways: CloseWay[] = who.takesPayment ? ['bill'] : [];
  // Completed, No Bill: the owner and managers, never while the salon holds a deposit for it (complete_without_bill).
  if (mayCloseLater(who.role) && item.deposit_status !== 'held') ways.push('noBill');
  if (item.status === 'in_progress') return startedWays(item, who.role)?.cancel ? [...ways, 'cancelStarted'] : ways;
  if (!can(who.role, 'noShowOrCancel')) return ways;
  return item.source === 'walk_in' ? [...ways, 'left'] : [...ways, 'noShow', 'cancel'];
}
