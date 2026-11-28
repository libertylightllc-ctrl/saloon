/**
 * A salon's sheet in Console → Salons (owner's brief, Part C). C3: WhatsApp (only with the owner's OK) and email,
 * the note in the owner's language with the salon's name, logged before it opens.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SalonSheet } from './SalonSheet';

const base: AdminSalon = {
  business_id: 'b-1',
  name: 'Palm Salon',
  code: 'palm22',
  created_at: '2026-10-01T08:00:00Z',
  owner_name: 'Layla',
  owner_email: 'layla@palm.test',
  branches: 1,
  paid_until: null,
  active: true,
  requested_at: null,
  requested_months: null,
  request_note: null,
  country_code: 'AE',
  timezone: 'Asia/Dubai',
  people: 3,
  monthly_minor: 5000,
  plan_currency: 'AED',
  trial: false,
  access_type: 'trial',
  free_until: '2026-12-20',
  pilot_code: null,
  admin_note: null,
  staff: 2,
  last_active: null,
  status: 'free',
  ended_on: null,
  owner_deleted_at: null,
  closed_at: null,
  close_note: null,
  closed_by_name: null,
  local_currency: 'AED',
  revenue: [],
  email: 'layla@palm.test',
  whatsapp: '+971501234567',
  whatsapp_ok_at: '2026-10-20T08:00:00Z',
  language: 'en',
  contacted_at: null,
  request_first_at: null,
  request_times: 0,
};

const mockLog = jest.fn();
jest.mock('./overviewApi', () => ({
  useLogContact: () => ({ mutateAsync: async (v: unknown) => mockLog(v), isPending: false, error: null }),
}));
jest.mock('@/features/plan/api', () => ({ useAdminPlanAction: () => ({ mutate: jest.fn(), isPending: false, error: null }) }));
jest.mock('./api', () => ({
  useCloseSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useSetTestSalon: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useTestSalons: () => ({ data: new Set() }),
}));
jest.mock('./AccessForm', () => ({ AccessForm: () => null }));

warmUpRendering();

const show = (salon: AdminSalon) =>
  renderInApp(
    <QueryClientProvider client={new QueryClient()}>
      <SalonSheet salon={salon} closed={false} onDone={jest.fn()} onHistory={jest.fn()} />
    </QueryClientProvider>,
  );

beforeEach(() => mockLog.mockReset());

it('WhatsApp, as the owner agreed: logged, then WhatsApp opens with the note naming the salon (C3)', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await show(base);
  expect(screen.getByTestId('console-contact-owner')).toHaveTextContent(/OK to WhatsApp \+971501234567 since 20 Oct 2026/);
  await waitFor(() => expect(screen.getByTestId('console-message-text')).toHaveTextContent(/Hello Layla,.*This is the Saloqo team, writing about Palm Salon\./s));
  await act(async () => fireEvent.press(screen.getByTestId('console-message-whatsapp')));
  expect(mockLog).toHaveBeenCalledWith({ business: 'b-1', channel: 'whatsapp', about: 'general' });
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/wa\.me\/971501234567\?text=Hello%20Layla%2C/));
});

it('no WhatsApp OK: email only, with the salon in the subject (C3)', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await show({ ...base, whatsapp: null, whatsapp_ok_at: null, contacted_at: '2026-11-25T08:00:00Z' });
  expect(screen.getByTestId('console-contact-last')).toHaveTextContent('Last message opened 25 Nov 2026');
  await waitFor(() => expect(screen.getByTestId('console-message-email')).toBeTruthy());
  expect(screen.queryByTestId('console-message-whatsapp')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('console-message-email')));
  expect(mockLog).toHaveBeenCalledWith({ business: 'b-1', channel: 'email', about: 'general' });
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/^mailto:layla@palm\.test\?subject=Palm%20Salon%20on%20Saloqo&body=/));
});

it('an owner that cannot be reached says so; a deleted owner has no contact section (C3)', async () => {
  await show({ ...base, whatsapp: null, email: null });
  expect(screen.getByTestId('console-message-none')).toHaveTextContent('No email or WhatsApp to reach the owner');
  await show({ ...base, owner_deleted_at: '2026-11-03T10:00:00Z', whatsapp: null, email: null });
  expect(screen.queryByTestId('console-contact-owner')).toBeNull();
});
