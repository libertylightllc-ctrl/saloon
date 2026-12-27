import { byCustomer, flagDays, maySetFlags } from './flags';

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
