/**
 * The customer page's choices for packages and memberships (Release 3.1, part E and H 31–32), pure so they are tested:
 * which badge each shows (in the Member badge's colours: green Active, amber Due Soon, orange Grace, red Paused, grey
 * "Paused Until …"), what is left as a share of a bar, which are history, and the membership's month maths (the months
 * still owed before the minimum, a pause's new due date).
 */
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import type { Tone } from '@/theme';

import type { CustomerMembership, CustomerPackage, MembershipPeriod } from '../balances';

export type BadgeKey =
  | 'prepaid.common.statusActive'
  | 'prepaid.common.endingSoon'
  | 'prepaid.common.ended'
  | 'prepaid.common.gracePeriod'
  | 'prepaid.common.paused'
  | 'prepaid.common.pausedUntil'
  | 'status.expired'
  | 'status.due_soon'
  | 'status.cancelled'
  | 'receipt.refunded';

export interface BadgeLook {
  tone: Tone;
  key: BadgeKey;
  /** The last paused day, for "Paused Until {{date}}". */
  date?: BusinessDate;
}

export function packageBadge(k: Pick<CustomerPackage, 'status' | 'ends_soon'>): BadgeLook {
  switch (k.status) {
    case 'refunded':
      return { tone: 'neutral', key: 'receipt.refunded' };
    case 'cancelled':
      return { tone: 'neutral', key: 'status.cancelled' };
    case 'expired':
      return { tone: 'error', key: 'status.expired' };
    case 'used_up':
      return { tone: 'neutral', key: 'prepaid.common.ended' };
    default:
      return k.ends_soon
        ? { tone: 'warning', key: 'prepaid.common.endingSoon' }
        : { tone: 'success', key: 'prepaid.common.statusActive' };
  }
}

export function membershipBadge(
  m: Pick<CustomerMembership, 'status' | 'state' | 'due_soon' | 'held_until'>,
): BadgeLook {
  if (m.status === 'cancelled') return { tone: 'neutral', key: 'status.cancelled' };
  if (m.state === 'held')
    return m.held_until
      ? { tone: 'neutral', key: 'prepaid.common.pausedUntil', date: m.held_until }
      : { tone: 'neutral', key: 'prepaid.common.paused' };
  if (m.state === 'paused') return { tone: 'error', key: 'prepaid.common.paused' };
  if (m.state === 'grace') return { tone: 'orange', key: 'prepaid.common.gracePeriod' };
  if (m.due_soon) return { tone: 'warning', key: 'status.due_soon' };
  return { tone: 'success', key: 'prepaid.common.statusActive' };
}

/** What is left as a share of the bar, 0–1 (nothing to count: 0). */
export function leftShare(left: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(1, Math.max(0, left / total));
}

/** A package still to use (shown first) or history (folded): used up, expired, refunded or cancelled. */
export const packageCurrent = (k: Pick<CustomerPackage, 'status'>) => k.status === 'active';

/** A membership still running (a cancelled one whose paid month runs is still shown), or history. */
export const membershipCurrent = (m: Pick<CustomerMembership, 'status' | 'state'>) =>
  m.status === 'active' || m.state !== 'cancelled';

/** The months still owed before the plan's minimum; 0 when there is none or it is paid (choice 5). */
export function minMonthsLeft(m: Pick<CustomerMembership, 'min_months' | 'months_paid'>): number {
  if (!m.min_months) return 0;
  return Math.max(0, m.min_months - (m.months_paid ?? 0));
}

/** Pause offered: a running, paid month today, on a plan that allows pauses, with days left this year. */
export function canPause(
  m: Pick<CustomerMembership, 'status' | 'state' | 'max_pause_days' | 'pause_days_left'>,
): boolean {
  return (
    m.status === 'active' &&
    m.state === 'active' &&
    m.max_pause_days !== null &&
    (m.pause_days_left ?? 0) > 0
  );
}

/** The next payment after a pause of `days` from today: it moves by the same days (pause_membership). */
export const pauseNewDue = (due: BusinessDate, days: number): BusinessDate =>
  shiftBusinessDate(due, days);

/** A month paid, as its first and last day (ends_on is the day after). */
export const periodDays = (
  p: Pick<MembershipPeriod, 'starts_on' | 'ends_on'>,
): { from: BusinessDate; to: BusinessDate } => ({
  from: p.starts_on,
  to: shiftBusinessDate(p.ends_on, -1),
});

/**
 * Words with a {{left}} count (prepaid.common.leftOf, prepaid.pause.left, prepaid.cancel.minLeft, errors.pause_too_long):
 * a number, not a side, so the RTL style rule (no `left`) is switched off here, once.
 */
export function withLeft<T extends Record<string, unknown>>(
  values: T,
  left: number,
): T & { left: number } {
  // eslint-disable-next-line no-restricted-syntax -- {{left}} is a count, not a style
  return { ...values, left };
}
