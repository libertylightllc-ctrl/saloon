import { offersTeam } from './offersTeam';

it('offers Staff to the owner only once the list has arrived and is empty', () => {
  expect(offersTeam('owner', [])).toBe(true);
  expect(offersTeam('owner', undefined)).toBe(false);
  expect(offersTeam('owner', [{}])).toBe(false);
});

it('offers it to nobody who may not add people', () => {
  for (const role of ['manager', 'cashier', 'staff', 'accountant'] as const) expect(offersTeam(role, [])).toBe(false);
});
