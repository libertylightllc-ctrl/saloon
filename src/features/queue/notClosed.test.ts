import type { Role } from '@/lib/permissions';

import { closeWays, isNotClosed } from './notClosed';

const TODAY = '2026-12-28';
const visit = (more: object = {}) => ({
  status: 'booked' as const, business_date: '2026-10-27', approval: null, source: 'app' as const, employee_id: 'sara', bather_id: null,
  sale_id: null, ready_at: null, picked_up_at: null, deposit_status: 'none' as const, home_visits: null, ...more,
});
const who = (role: Role, more: object = {}) => ({ role, employeeId: null, takesPayment: true, ...more });

describe('visits nobody closed', () => {
  it('from the next day on, never today or later', () => {
    expect(isNotClosed(visit(), TODAY)).toBe(true);
    expect(isNotClosed(visit({ business_date: '2026-12-27', status: 'waiting' }), TODAY)).toBe(true);
    for (const business_date of [TODAY, '2026-12-29']) expect(isNotClosed(visit({ business_date }), TODAY)).toBe(false);
  });

  it('only what is still open, and not a request the salon never answered', () => {
    for (const status of ['completed', 'cancelled', 'no_show']) expect(isNotClosed(visit({ status }) as never, TODAY)).toBe(false);
    expect(isNotClosed(visit({ approval: 'waiting' }) as never, TODAY)).toBe(false);
  });

  it('a booking: the bill, no-show or cancel; without a bill only for the owner and managers', () => {
    for (const role of ['owner', 'manager'] as Role[]) expect(closeWays(visit(), who(role))).toEqual(['bill', 'noBill', 'noShow', 'cancel']);
    expect(closeWays(visit(), who('cashier'))).toEqual(['bill', 'noShow', 'cancel']);
    expect(closeWays(visit({ deposit_status: 'held' as const }), who('owner'))).toEqual(['bill', 'noShow', 'cancel']);
  });

  it('a walk-in is never a no-show: it left', () => {
    for (const status of ['waiting', 'booked'] as const) expect(closeWays(visit({ status, source: 'walk_in' as const }), who('owner'))).toEqual(['bill', 'noBill', 'left']);
  });

  it('a started visit: the bill, and Cancel Visit for the owner and managers', () => {
    expect(closeWays(visit({ status: 'in_progress' }), who('manager'))).toEqual(['bill', 'noBill', 'cancelStarted']);
    expect(closeWays(visit({ status: 'in_progress' }), who('cashier'))).toEqual(['bill']);
    expect(closeWays(visit({ status: 'in_progress', deposit_status: 'held' as const }), who('owner'))).toEqual(['bill']);
  });

  it('a stylist: only their own, and only when they take payments', () => {
    expect(closeWays(visit(), who('staff', { employeeId: 'sara' }))).toEqual(['bill']);
    expect(closeWays(visit(), who('staff', { employeeId: 'sara', takesPayment: false }))).toEqual([]);
    expect(closeWays(visit(), who('staff', { employeeId: 'noor' }))).toEqual([]);
    expect(closeWays(visit({ employee_id: null }), who('staff', { employeeId: 'noor' }))).toEqual([]);
  });
});
