import type { Role } from '@/lib/permissions';

import { cancelledAfterStart, startedWays } from './startedVisit';

const visit = (more: object = {}) => ({ status: 'in_progress' as const, sale_id: null, ready_at: null, picked_up_at: null, deposit_status: 'none' as const, home_visits: null, ...more });
const T = '2026-12-27T10:00:00Z';

describe('a visit started by mistake', () => {
  it('the owner and managers can put it back or cancel it', () => {
    for (const role of ['owner', 'manager'] as Role[]) expect(startedWays(visit(), role)).toEqual({ putBack: true, cancel: true, why: null });
  });

  it('nobody else sees the buttons', () => {
    for (const role of ['cashier', 'staff', 'accountant'] as Role[]) expect(startedWays(visit(), role)).toBeNull();
  });

  it('only a started visit without a bill', () => {
    for (const status of ['booked', 'waiting', 'completed', 'cancelled', 'no_show'] as const) expect(startedWays({ ...visit(), status }, 'owner')).toBeNull();
    expect(startedWays(visit({ sale_id: 'x' }), 'owner')).toBeNull();
    expect(startedWays(null, 'owner')).toBeNull();
  });

  it.each([
    ['a held deposit: put back only', { deposit_status: 'held' }, true, 'visit_has_deposit'],
    ['a pet that is ready', { ready_at: T }, false, 'visit_is_ready'],
    ['a pet that was picked up', { picked_up_at: T }, false, 'visit_is_ready'],
    ['a home visit that is done', { home_visits: { done_at: T } }, false, 'visit_is_done'],
  ])('%s', (_, more, putBack, why) => {
    expect(startedWays(visit(more), 'owner')).toEqual({ putBack, cancel: false, why });
  });

  it('a home visit that only arrived has both', () => {
    expect(startedWays(visit({ home_visits: { done_at: null } }), 'owner')).toEqual({ putBack: true, cancel: true, why: null });
  });

  it('the list knows a visit that was cancelled after it was started', () => {
    expect(cancelledAfterStart({ status: 'cancelled', started_at: T, cancel_reason: 'Wrong person' })).toBe('Wrong person');
    expect(cancelledAfterStart({ status: 'cancelled', started_at: null, cancel_reason: 'Ill' })).toBeNull();
    expect(cancelledAfterStart({ status: 'completed', started_at: T, cancel_reason: null })).toBeNull();
  });
});
