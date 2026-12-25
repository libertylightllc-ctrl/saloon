/**
 * Console → Settings → Terms and a salon's records (still-open brief of 29 Nov 2026, Part 3.4): the current terms and
 * how many accepted; a new date with a reason, confirmed; a salon owner's terms, choices and records.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { OwnerConsents } from './privacyApi';
import { SalonConsents } from './SalonConsents';
import { newTermsDate, TermsCard } from './TermsCard';
import { testSalon } from './testSalon';

const mockSet = jest.fn();
const layla: OwnerConsents = {
  name: 'Layla',
  terms_version: '2026-12-01',
  accepted_version: '2026-11-29',
  accepted_at: '2026-11-29T08:00:00Z',
  needs_terms: true,
  whatsapp_phone: '+971501234567',
  whatsapp_ok: true,
  whatsapp_at: '2026-11-29T08:00:00Z',
  marketing_ok: false,
  marketing_at: null,
  history: [
    { kind: 'whatsapp', granted: true, version: null, source: 'sign_up', created_at: '2026-11-29T08:00:00Z' },
    { kind: 'terms', granted: true, version: '2026-11-29', source: 'sign_up', created_at: '2026-11-29T08:00:00Z' },
  ],
};
jest.mock('./privacyApi', () => ({
  ...jest.requireActual('./privacyApi'),
  useAdminTerms: () => ({ data: { terms_version: '2026-11-29', accounts: 40, accepted: 31 }, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useSetTermsVersion: () => ({ mutate: (v: unknown) => mockSet(v), isPending: false, error: null }),
  useSalonConsents: () => ({ data: [layla], error: null }),
}));
jest.mock('@/lib/dates', () => ({ ...jest.requireActual('@/lib/dates'), businessDate: () => '2026-12-01' }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('a new terms date: after the current one, not in the future, a real day', () => {
  expect(newTermsDate('2026-12-01', '2026-11-29', '2026-12-01')).toBe('2026-12-01');
  expect(newTermsDate('2026-11-29', '2026-11-29', '2026-12-01')).toBeNull();
  expect(newTermsDate('2026-12-02', '2026-11-29', '2026-12-01')).toBeNull();
  expect(newTermsDate('2026-11-31', '2026-11-29', '2026-12-01')).toBeNull();
  expect(newTermsDate('1 Dec', '2026-11-29', '2026-12-01')).toBeNull();
});

it('the current terms, how many accepted; a new date with a reason, confirmed', async () => {
  await renderInApp(<TermsCard />);
  expect(screen.getByTestId('console-terms-current')).toHaveTextContent('Current terms: 29 Nov 2026 · accepted by 31 of 40 accounts');
  expect(screen.getByTestId('console-terms-set')).toBeDisabled();
  // The date starts empty: nothing can be set by pressing the button by mistake (owner, 26 Dec 2026).
  expect(screen.getByTestId('console-terms-date')).toHaveProp('value', '');
  await fireEvent.changeText(screen.getByTestId('console-terms-reason'), 'New refunds section');
  expect(screen.getByTestId('console-terms-set')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-terms-date'), '2026-12-01');
  await act(async () => fireEvent.press(screen.getByTestId('console-terms-set')));
  expect(screen.getByTestId('console-terms-confirm')).toHaveTextContent(/Every owner will be asked to accept the terms of 1 Dec 2026/);
  await act(async () => fireEvent.press(screen.getByTestId('console-terms-yes')));
  expect(mockSet).toHaveBeenCalledWith({ version: '2026-12-01', reason: 'New refunds section' });
});

it('a salon owner: the terms accepted, asked again; WhatsApp yes; marketing no; the records', async () => {
  await renderInApp(<SalonConsents salon={testSalon} />);
  const card = screen.getByTestId('console-consent-Layla');
  expect(card).toHaveTextContent(/Accepted the terms of 29 Nov 2026 on 29 Nov 2026; asked to accept the new terms at their next sign-in\./);
  expect(card).toHaveTextContent(/WhatsApp: yes, since 29 Nov 2026/);
  expect(card).toHaveTextContent(/Marketing emails: no/);
  await act(async () => fireEvent.press(screen.getByTestId('console-consent-records-Layla')));
  expect(screen.getAllByTestId('console-consent-record').map((r) => r.props.children)).toEqual([
    '29 Nov 2026 · WhatsApp: yes · at sign-up',
    '29 Nov 2026 · Terms of 29 Nov 2026 accepted · at sign-up',
  ]);
});
