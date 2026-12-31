import { plansFor, publicPlans } from '@/features/plan/api';

import { planFigures } from './price';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const rows = (list: string, prices: Record<string, [number, number, number, number]>) =>
  Object.entries(prices).flatMap(([plan, [three, six, twelve, person]]) =>
    [three, six, twelve].map((branch_minor, i) => ({ list, plan, months: [3, 6, 12][i]!, branch_minor, person_minor: person })),
  );
const all = [
  ...rows('standard', { starter: [2997, 5395, 9590, 897], advanced: [5997, 10795, 19190, 0], team: [8997, 16195, 28790, 897] }),
  ...rows('lower', { starter: [1797, 3235, 5750, 597], advanced: [2997, 5395, 9590, 0], team: [4197, 7555, 13430, 597] }),
];

it('shows a month as a third of the 3-month price, for both lists', () => {
  const p = publicPlans({ new_plans: true, plans: all, lower_countries: ['IN'] })!;
  expect(planFigures(p.standard)).toEqual({ starter: 'USD\u00a09.99', advanced: 'USD\u00a019.99', team: 'USD\u00a029.99', extra: 'USD\u00a02.99', starterExtra: 'USD\u00a02.99' });
  expect(planFigures(p.lower)).toEqual({ starter: 'USD\u00a05.99', advanced: 'USD\u00a09.99', team: 'USD\u00a013.99', extra: 'USD\u00a01.99', starterExtra: 'USD\u00a01.99' });
});

it('keeps the one price while the plans are off, or a price is missing', () => {
  expect(publicPlans({ new_plans: false, plans: all })).toBeNull();
  expect(publicPlans({ new_plans: true, plans: all.slice(1) })).toBeNull();
  expect(publicPlans({})).toBeNull();
});

it('gives a country only its own prices, and the standard ones while it is not known', () => {
  const p = publicPlans({ new_plans: true, plans: all, lower_countries: ['IN', 'PK'] })!;
  expect(['IN', 'PK'].map((c) => planFigures(plansFor(p, c)).starter)).toEqual(['USD\u00a05.99', 'USD\u00a05.99']);
  expect(['AE', 'GB', 'ZZ', null, undefined].map((c) => planFigures(plansFor(p, c)).starter)).toEqual(Array(5).fill('USD\u00a09.99'));
});
