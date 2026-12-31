import { byCustomer, flagDays, isFlagReason, maySetFlags } from './flags';
import { offersState } from './offers';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

it('puts both flags of a customer together', () => {
  const set_at = '2026-12-27T10:00:00Z';
  const found = byCustomer([
    { customer_id: 'a', kind: 'blocked', set_at },
    { customer_id: 'b', kind: 'deposit', set_at },
    { customer_id: 'a', kind: 'deposit', set_at },
  ]);
  expect(found.get('a')?.map((f) => f.kind)).toEqual(['blocked', 'deposit']);
  expect(found.get('b')).toHaveLength(1);
});
it('says how old a flag is in whole days, never less than none', () => {
  expect(flagDays('2026-12-01T10:00:00Z', new Date('2026-12-27T09:00:00Z'))).toBe(25);
  expect(flagDays('2026-12-27T10:00:00Z', new Date('2026-12-27T09:59:00Z'))).toBe(0);
});
it('only the owner and managers set flags', () => {
  expect((['owner', 'manager', 'cashier', 'staff', 'accountant'] as const).filter(maySetFlags)).toEqual(['owner', 'manager']);
});
it('knows the reasons of the list; an older reason in own words is only shown', () => {
  expect(['missed_visits', 'late_cancellation', 'other'].every(isFlagReason)).toBe(true);
  expect(isFlagReason('Was rude')).toBe(false);
  expect(isFlagReason(undefined)).toBe(false);
});
it('a yes to offers without its day counts as not asked', () => {
  const c = { marketing_opt_in: true, offers_yes_on: null, offers_stopped_on: null };
  expect(offersState(c)).toBe('notAsked');
  expect(offersState({ ...c, offers_yes_on: '2027-01-10' })).toBe('yes');
  expect(offersState({ marketing_opt_in: false, offers_yes_on: '2027-01-10', offers_stopped_on: '2027-01-12' })).toBe('stopped');
  expect(offersState({ ...c, marketing_opt_in: false })).toBe('notAsked');
});
