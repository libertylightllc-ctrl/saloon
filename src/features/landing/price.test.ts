import { publicPlans } from '@/features/plan/api';

import { planFigures } from './price';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const rows = (prices: Record<string, [number, number, number, number]>) =>
  Object.entries(prices).flatMap(([plan, [three, six, twelve, person]]) =>
    [three, six, twelve].map((branch_minor, i) => ({ plan, months: [3, 6, 12][i]!, branch_minor, person_minor: person })),
  );
const standard = rows({ starter: [2997, 5395, 9590, 897], advanced: [5997, 10795, 19190, 0], team: [8997, 16195, 28790, 897] });
const lower = rows({ starter: [1797, 3235, 5750, 597], advanced: [2997, 5395, 9590, 0], team: [4197, 7555, 13430, 597] });
const figures = (plans: typeof standard) => planFigures(publicPlans({ new_plans: true, plans })!);

it('shows a month as a third of the 3-month price, whichever price the server answered with', () => {
  expect(figures(standard)).toEqual({ starter: 'USD\u00a09.99', advanced: 'USD\u00a019.99', team: 'USD\u00a029.99', extra: 'USD\u00a02.99', starterExtra: 'USD\u00a02.99' });
  expect(figures(lower)).toEqual({ starter: 'USD\u00a05.99', advanced: 'USD\u00a09.99', team: 'USD\u00a013.99', extra: 'USD\u00a01.99', starterExtra: 'USD\u00a01.99' });
});

it('has no plans while they are off, a price is missing, or the price shows later', () => {
  expect(publicPlans({ new_plans: false, plans: standard })).toBeNull();
  expect(publicPlans({ new_plans: true, plans: standard.slice(1) })).toBeNull();
  expect(publicPlans({ new_plans: true, plans: null })).toBeNull();
  expect(publicPlans({})).toBeNull();
});
