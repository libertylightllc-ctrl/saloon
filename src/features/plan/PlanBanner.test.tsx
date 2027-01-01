/**
 * Home's plan banner when a card payment is disputed (still-open brief of 29 Nov 2026, Part 2.4): the owner sees
 * "Payment failed · access until <date>"; staff see nothing; once billing is off, nothing either. Made-up salon.
 */
import { screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { PlanStatus } from './api';
import { PlanBanner } from './PlanBanner';

let mockRole = 'owner';
let mockPlan: Partial<PlanStatus> = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1', name: 'Palm Salon', code: 'palm22' }, role: mockRole }),
}));
// As on the website; the store apps show no way to pay.
jest.mock('./storePolicy', () => ({ ...jest.requireActual('./storePolicy'), canOfferPlans: true }));
jest.mock('./api', () => ({
  ...jest.requireActual('./api'),
  usePlanStatus: () => ({ data: mockPlan }),
}));

const disputed: Partial<PlanStatus> = {
  active: true,
  billing_enabled: true,
  access_type: 'paid',
  free: false,
  free_until: null,
  paid: true,
  paid_until: '2026-12-28',
  grace_until: '2026-12-06',
  today: '2026-11-29',
  monthly_minor: 5000,
  currency: 'AED',
};

warmUpRendering();

it('the owner: payment failed, and until when', async () => {
  mockRole = 'owner';
  mockPlan = disputed;
  await renderInApp(<PlanBanner />);
  expect(screen.getByTestId('plan-grace')).toBeTruthy();
  expect(screen.getByText(/Payment Failed · Access Until 6 Dec/)).toBeTruthy();
  expect(screen.getByText('Your card payment was disputed with your bank, so the salon stays open only until that day.')).toBeTruthy();
});

it('staff see nothing; nor does anyone while billing is off or without a dispute', async () => {
  mockRole = 'cashier';
  mockPlan = disputed;
  await renderInApp(<PlanBanner />);
  expect(screen.queryByTestId('plan-grace')).toBeNull();
  mockRole = 'owner';
  mockPlan = { ...disputed, billing_enabled: false };
  await renderInApp(<PlanBanner />);
  expect(screen.queryByTestId('plan-grace')).toBeNull();
  mockPlan = { ...disputed, grace_until: null };
  await renderInApp(<PlanBanner />);
  expect(screen.queryByTestId('plan-grace')).toBeNull();
});

/** A paid plan does not renew by itself (owner, 1 Jan 2027): its owner is told, with words about the plan, never free time. */
describe('a paid plan near its end', () => {
  const paid: Partial<PlanStatus> = {
    ...disputed,
    grace_until: null,
    free_until: '2026-10-01',
    paid_until: '2027-01-12',
    new_plans: true,
  };
  const show = async (p: Partial<PlanStatus>, role = 'owner') => {
    mockRole = role;
    mockPlan = { ...paid, ...p };
    await renderInApp(<PlanBanner />);
  };

  it.each(['2026-12-29', '2027-01-01', '2027-01-09'])('the owner sees the day and that it does not renew (%s)', async (today) => {
    await show({ today });
    expect(screen.getByText('Your plan ends on 12 January 2027.')).toBeTruthy();
    expect(screen.getByText('It does not renew by itself.')).toBeTruthy();
    expect(screen.getByTestId('plan-ending-open')).toBeTruthy();
  });
  it('on the last day it says today', async () => {
    await show({ today: '2027-01-12' });
    expect(screen.getByText('Your plan ends today, 12 January 2027.')).toBeTruthy();
  });
  it('nothing 15 days before, for staff, when the next period is paid, or for a salon free for good', async () => {
    await show({ today: '2026-12-28' });
    expect(screen.queryByTestId('plan-ending')).toBeNull();
    await show({ today: '2027-01-01' }, 'manager');
    expect(screen.queryByTestId('plan-ending')).toBeNull();
    await show({ today: '2027-01-01', paid_until: '2027-04-12' });
    expect(screen.queryByTestId('plan-ending')).toBeNull();
    await show({ today: '2027-01-01', access_type: 'comp', free: true });
    expect(screen.queryByTestId('plan-ending')).toBeNull();
  });
  it('after the end: the plan has ended and the data is safe, never "free time"', async () => {
    await show({ today: '2027-01-13', active: false, paid: false });
    expect(screen.getByText('Your plan has ended')).toBeTruthy();
    expect(screen.getByText(/^Your data is safe\./)).toBeTruthy();
    expect(screen.queryByText(/free time/i)).toBeNull();
  });
  it('a salon that never paid, and a pilot, still read about their free time', async () => {
    await show({ today: '2027-01-13', active: false, paid: false, paid_until: null, free_until: '2027-01-12', access_type: 'trial' });
    expect(screen.getByText('Your free time has ended')).toBeTruthy();
    await show({ today: '2027-01-09', paid: false, free: true, paid_until: null, free_until: '2027-01-12', access_type: 'pilot' });
    expect(screen.getByTestId('plan-trial')).toBeTruthy();
    expect(screen.queryByTestId('plan-ending')).toBeNull();
  });
});
