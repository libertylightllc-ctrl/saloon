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
  expect(screen.getByText(/Payment failed · access until 6 Dec/)).toBeTruthy();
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
