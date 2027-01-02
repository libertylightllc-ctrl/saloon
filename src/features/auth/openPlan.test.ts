import { Platform } from 'react-native';

import { planOpened, planWaits, rememberPlanLink } from './openPlan';

const store = new Map<string, string>();
const now = 1_000_000_000;

beforeAll(() => {
  Platform.OS = 'web' as typeof Platform.OS;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } },
  });
});
beforeEach(() => store.clear());

it('remembers the plan page for 30 minutes, and only once', () => {
  rememberPlanLink('/plan', now);
  expect(planWaits(now + 60_000)).toBe(true);
  expect(planWaits(now + 31 * 60_000)).toBe(false);
  planOpened();
  expect(planWaits(now + 60_000)).toBe(false);
});

it.each(['/', '/sales', '/plan/x', '//example.com/plan', null])('remembers no other address: %s', (path) => {
  rememberPlanLink(path, now);
  expect(planWaits(now)).toBe(false);
});
