import type { CustomerMembership } from '../balances';
import {
  canPause,
  leftShare,
  membershipBadge,
  membershipCurrent,
  minMonthsLeft,
  packageBadge,
  packageCurrent,
  pauseNewDue,
  periodDays,
} from './look';

const m = (over: Partial<CustomerMembership> = {}) =>
  ({
    status: 'active',
    state: 'active',
    due_soon: false,
    held_until: null,
    min_months: null,
    months_paid: 1,
    max_pause_days: null,
    pause_days_left: null,
    ...over,
  }) as CustomerMembership;

describe('the customer page: badges (Release 3.1, E and H 30)', () => {
  it('gives each package its badge', () => {
    expect(packageBadge({ status: 'active', ends_soon: false })).toEqual({
      tone: 'success',
      key: 'prepaid.common.statusActive',
    });
    expect(packageBadge({ status: 'active', ends_soon: true })).toEqual({
      tone: 'warning',
      key: 'prepaid.common.endingSoon',
    });
    expect(packageBadge({ status: 'expired', ends_soon: false })).toEqual({
      tone: 'error',
      key: 'status.expired',
    });
    expect(packageBadge({ status: 'used_up', ends_soon: false })).toEqual({
      tone: 'neutral',
      key: 'prepaid.common.ended',
    });
    expect(packageBadge({ status: 'cancelled', ends_soon: false })).toEqual({ tone: 'neutral', key: 'status.cancelled' });
    expect(packageBadge({ status: 'refunded', ends_soon: false })).toEqual({
      tone: 'neutral',
      key: 'receipt.refunded',
    });
  });

  it('gives each membership the Member badge colours', () => {
    expect(membershipBadge(m())).toEqual({ tone: 'success', key: 'prepaid.common.statusActive' });
    expect(membershipBadge(m({ due_soon: true }))).toEqual({
      tone: 'warning',
      key: 'status.due_soon',
    });
    expect(membershipBadge(m({ state: 'grace' }))).toEqual({
      tone: 'orange',
      key: 'prepaid.common.gracePeriod',
    });
    expect(membershipBadge(m({ state: 'paused' }))).toEqual({
      tone: 'error',
      key: 'prepaid.common.paused',
    });
    expect(membershipBadge(m({ state: 'held', held_until: '2027-01-10' }))).toEqual({
      tone: 'neutral',
      key: 'prepaid.common.pausedUntil',
      date: '2027-01-10',
    });
    expect(membershipBadge(m({ status: 'cancelled', state: 'active' }))).toEqual({
      tone: 'neutral',
      key: 'status.cancelled',
    });
  });

  it('folds used-up, expired, refunded and ended ones under History', () => {
    expect(packageCurrent({ status: 'active' })).toBe(true);
    expect(packageCurrent({ status: 'used_up' })).toBe(false);
    expect(membershipCurrent(m())).toBe(true);
    // Cancelled, but the month paid still runs: still shown.
    expect(membershipCurrent(m({ status: 'cancelled', state: 'active' }))).toBe(true);
    expect(membershipCurrent(m({ status: 'cancelled', state: 'cancelled' }))).toBe(false);
  });

  it('fills the bar with what is left', () => {
    expect(leftShare(9, 10)).toBe(0.9);
    expect(leftShare(0, 10)).toBe(0);
    expect(leftShare(12, 10)).toBe(1);
    expect(leftShare(3, 0)).toBe(0);
  });
});

describe('the membership month maths (H 31–32)', () => {
  it('counts the months still owed before the minimum (choice 5)', () => {
    expect(minMonthsLeft(m({ min_months: 6, months_paid: 2 }))).toBe(4);
    expect(minMonthsLeft(m({ min_months: 6, months_paid: 6 }))).toBe(0);
    expect(minMonthsLeft(m({ min_months: 3, months_paid: 5 }))).toBe(0);
    expect(minMonthsLeft(m({ min_months: null, months_paid: 1 }))).toBe(0);
  });

  it('offers Pause for a running month on a plan with pause days left', () => {
    expect(canPause(m({ max_pause_days: 30, pause_days_left: 30 }))).toBe(true);
    expect(canPause(m({ max_pause_days: 30, pause_days_left: 0 }))).toBe(false);
    expect(canPause(m({ max_pause_days: null }))).toBe(false);
    expect(canPause(m({ max_pause_days: 30, pause_days_left: 10, state: 'grace' }))).toBe(false);
    expect(canPause(m({ max_pause_days: 30, pause_days_left: 10, state: 'held' }))).toBe(false);
    expect(canPause(m({ max_pause_days: 30, pause_days_left: 10, status: 'cancelled' }))).toBe(
      false,
    );
  });

  it('moves the next payment by the days paused, across a month and a year', () => {
    expect(pauseNewDue('2026-12-25', 10)).toBe('2027-01-04');
    expect(pauseNewDue('2027-02-20', 14)).toBe('2027-03-06');
  });

  it('shows a month paid up to the day before its end', () => {
    expect(periodDays({ starts_on: '2026-12-01', ends_on: '2027-01-01' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });
});
