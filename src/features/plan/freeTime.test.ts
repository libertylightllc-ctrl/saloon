/** Plans in the free time (owner, 23 Dec 2026): when they show, and what the summary says about when they start. */
import type { TFunction } from 'i18next';

import { showsPlans, startsAfterFree } from './api';
import { changeLine } from './PlanChooser';
import type { PlanOffer } from './offersApi';

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

const t = ((k: string, v?: Record<string, string>) => `${k}(${Object.values(v ?? {}).join(',')})`) as unknown as TFunction;
const day = (d: string) => d;
const offer: PlanOffer = {
  months: 3, change: 'new', price_minor: 2997, credit_minor: 0, due_minor: 2997,
  starts_on: '2026-12-28', ends_on: '2027-03-28', problem: null,
};

describe('when the plans show', () => {
  const free = { billing_enabled: true, free: true, new_plans: true, access_type: 'trial' as const };
  it('at any time in the free time, once the new plans are sold', () => {
    expect(showsPlans(free)).toBe(true);
    expect(showsPlans({ ...free, access_type: 'pilot' })).toBe(true);
    expect(showsPlans({ ...free, access_type: 'paid' })).toBe(true);
  });
  it('not for a salon free for good, with the new plans off, or with billing off', () => {
    expect(showsPlans({ ...free, access_type: 'comp' })).toBe(false);
    expect(showsPlans({ ...free, new_plans: false })).toBe(false);
    expect(showsPlans({ ...free, billing_enabled: false })).toBe(false);
  });
  it('and after the free time as before', () => {
    expect(showsPlans({ ...free, free: false, new_plans: false })).toBe(true);
  });
});

describe('when a plan starts', () => {
  it('in the free time: after its last day, said so', () => {
    expect(changeLine(offer, '2026-12-23', t, day)).toBe('plan.choose.newAfterFree(2026-12-28,2027-03-28)');
    expect(changeLine({ ...offer, change: 'now', credit_minor: 2997 }, '2026-12-23', t, day)).toMatch(/^plan\.choose\.nowAfterFree\(2026-12-28,2027-03-28,USD.29\.97\)$/);
  });
  it('without free time: today', () => {
    expect(changeLine(offer, '2026-12-28', t, day)).toBe('plan.choose.new(2026-12-28,2027-03-28)');
    expect(changeLine({ ...offer, change: 'now' }, '2026-12-28', t, day)).toMatch(/^plan\.choose\.now\(/);
  });
  it('a plan paid for in the free time waits for the day after it', () => {
    const p = { free: true, free_until: '2026-12-31', paid_until: '2027-04-01', access_type: 'paid' as const };
    expect(startsAfterFree(p)).toBe('2027-01-01');
    expect(startsAfterFree({ ...p, paid_until: '2026-12-29' })).toBeNull();
    expect(startsAfterFree({ ...p, paid_until: null })).toBeNull();
    expect(startsAfterFree({ ...p, free: false })).toBeNull();
    expect(startsAfterFree({ ...p, access_type: 'comp' })).toBeNull();
  });
});
