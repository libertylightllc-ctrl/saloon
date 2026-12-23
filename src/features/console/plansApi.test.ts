import { filledFrom3, lengthsOf, otherCardCountry, planCounts, type PlanPrice } from './plansApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('filling 6 and 12 months from 3', () => {
  it.each([
    // [3 months, 6 at 10% off, 12 at 20% off] of the brief's lists.
    [2997, 5395, 9590],
    [5997, 10795, 19190],
    [8997, 16195, 28790],
    [1797, 3235, 5750],
    [4197, 7555, 13430],
  ])('%i → %i, %i', (three, six, twelve) => {
    const l = filledFrom3({ branch_minor: three, person_minor: 897 });
    expect([l[6].branch_minor, l[12].branch_minor]).toEqual([six, twelve]);
    expect([l[6].person_minor, l[12].person_minor]).toEqual([1615, 2870]);
  });
});

it('a plan needs all three lengths to be shown', () => {
  const row = (months: 3 | 6 | 12): PlanPrice => ({ price_list: 'standard', plan: 'starter', months, branch_minor: months * 999, person_minor: 0, included_people: 5 });
  expect(lengthsOf({ prices: [row(3), row(6)] }, 'standard', 'starter')).toBeNull();
  expect(lengthsOf({ prices: [row(3), row(6), row(12)] }, 'standard', 'starter')?.[6].branch_minor).toBe(5994);
  expect(lengthsOf({ prices: [row(3), row(6), row(12)] }, 'lower', 'starter')).toBeNull();
});

it('counts paying salons per plan, without test salons', () => {
  const salon = (business_id: string, status: 'paid' | 'free' = 'paid') => ({ business_id, status });
  const plans = new Map([
    ['a', { plan: 'starter' as const }],
    ['b', { plan: 'existing' as const }],
    ['c', { plan: 'starter' as const }],
    ['d', { plan: null }],
  ]);
  expect(planCounts([salon('a'), salon('b'), salon('c'), salon('d'), salon('e', 'free')], plans, new Set(['c']))).toEqual({ starter: 1, advanced: 0, team: 0, existing: 1 });
});

it('marks a card from another country than the price', () => {
  expect(otherCardCountry({ card_country: 'US', price_country: 'IN' })).toBe(true);
  expect(otherCardCountry({ card_country: 'IN', price_country: 'IN' })).toBe(false);
  expect(otherCardCountry({ card_country: null, price_country: 'IN' })).toBe(false);
  expect(otherCardCountry(undefined)).toBe(false);
});
