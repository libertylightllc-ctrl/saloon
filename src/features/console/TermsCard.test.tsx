/**
 * Console → Settings → Terms and a salon's records (still-open brief of 29 Nov 2026, Part 3.4): the current terms and
 * how many accepted; a small or an important change with a reason, confirmed; a salon owner's terms, choices and records.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { OwnerConsents } from './privacyApi';
import { SalonConsents } from './SalonConsents';
import { changeDate, firstDate, TermsCard } from './TermsCard';
import { testSalon } from './testSalon';

const mockChange = jest.fn();
beforeEach(() => mockChange.mockReset());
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
    { kind: 'whatsapp', granted: true, version: null, terms_page: null, privacy_page: null, source: 'sign_up', created_at: '2026-11-29T08:00:00Z' },
    { kind: 'terms', granted: true, version: '2026-11-29', terms_page: '2026-11-29', privacy_page: '2026-11-30', source: 'sign_up', created_at: '2026-11-30T08:00:00Z' },
    { kind: 'terms', granted: true, version: '2026-11-29', terms_page: null, privacy_page: null, source: 'sign_up', created_at: '2026-11-29T08:00:00Z' },
  ],
};
jest.mock('./privacyApi', () => ({
  ...jest.requireActual('./privacyApi'),
  useAdminTerms: () => ({ data: { terms_version: '2026-11-29', terms_updated: '2026-11-29', privacy_updated: '2026-11-30', accounts: 40, accepted: 31 }, isPending: false, isError: false, error: null, refetch: jest.fn() }),
  useChangeLegalPage: () => ({ mutate: (v: unknown) => mockChange(v), reset: jest.fn(), isPending: false, error: null }),
  useSalonConsents: () => ({ data: [layla], error: null }),
}));
jest.mock('@/lib/dates', () => ({ ...jest.requireActual('@/lib/dates'), businessDate: () => '2026-12-01' }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const settings = { terms_version: '2026-11-29', terms_updated: '2026-11-29', privacy_updated: '2026-11-30', accounts: 40, accepted: 31 };

it('the first day a change may have, a real day and not in the future', () => {
  expect(firstDate(settings, 'terms', false)).toBe('2026-11-29');
  expect(firstDate(settings, 'terms', true)).toBe('2026-11-30');
  expect(firstDate({ ...settings, privacy_updated: '2026-12-01' }, 'privacy', true)).toBe('2026-12-01');
  expect(changeDate('2026-12-01', '2026-11-30', '2026-12-01')).toBe('2026-12-01');
  expect(changeDate('2026-11-30', '2026-11-30', '2026-12-01')).toBe('2026-11-30');
  expect(changeDate('2026-11-29', '2026-11-30', '2026-12-01')).toBeNull();
  expect(changeDate('2026-12-02', '2026-11-30', '2026-12-01')).toBeNull();
  expect(changeDate('2026-11-31', '2026-11-30', '2026-12-01')).toBeNull();
  expect(changeDate('1 Dec', '2026-11-30', '2026-12-01')).toBeNull();
});

const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

it('a small change: only that page\u2019s date, one question, nobody asked', async () => {
  await renderInApp(<TermsCard />);
  expect(screen.getByTestId('console-terms-updated')).toHaveTextContent('Terms Of Use: last updated 29 Nov 2026');
  expect(screen.getByTestId('console-privacy-updated')).toHaveTextContent('Privacy Policy: last updated 30 Nov 2026');
  expect(screen.getByTestId('console-terms-current')).toHaveTextContent('Accept again since 29 Nov 2026 · accepted by 31 of 40 accounts');
  // Nothing chosen and the date empty: nothing can be set by mistake. What counts as small stands there already.
  expect(screen.getByTestId('console-terms-date')).toHaveProp('value', '');
  expect(screen.getByTestId('console-terms-kind-hint')).toHaveTextContent(/Not sure\? Ask the lawyer first\./);
  await fireEvent.changeText(screen.getByTestId('console-terms-reason'), 'A clearer sentence');
  await fireEvent.changeText(screen.getByTestId('console-terms-date'), '2026-12-01');
  expect(screen.getByTestId('console-terms-set')).toBeDisabled();
  await press('console-terms-page-privacy');
  expect(screen.getByTestId('console-terms-set')).toBeDisabled();
  await press('console-terms-small');
  await press('console-terms-set');
  expect(screen.getByTestId('console-terms-confirm')).toHaveTextContent(/Privacy Policy will say “Last updated 1 Dec 2026”\. Nobody is asked/);
  await press('console-terms-yes');
  expect(mockChange).toHaveBeenCalledTimes(1);
  expect(mockChange).toHaveBeenCalledWith({ page: 'privacy', date: '2026-12-01', important: false, reason: 'A clearer sentence' });
});

it('an important change: two questions, then everyone is asked', async () => {
  await renderInApp(<TermsCard />);
  await press('console-terms-page-terms');
  await press('console-terms-important');
  await fireEvent.changeText(screen.getByTestId('console-terms-reason'), 'New refunds section');
  await fireEvent.changeText(screen.getByTestId('console-terms-date'), '2026-12-01');
  await press('console-terms-set');
  expect(screen.getByTestId('console-terms-confirm')).toHaveTextContent(/every owner will be asked to accept/);
  await press('console-terms-yes');
  expect(mockChange).not.toHaveBeenCalled();
  expect(screen.getByTestId('console-terms-confirm')).toHaveTextContent(/40 accounts must accept/);
  // Another choice takes both questions back.
  await press('console-terms-small');
  expect(screen.queryByTestId('console-terms-confirm')).toBeNull();
  await press('console-terms-important');
  await press('console-terms-set');
  await press('console-terms-yes');
  await press('console-terms-yes-twice');
  expect(mockChange).toHaveBeenCalledWith({ page: 'terms', date: '2026-12-01', important: true, reason: 'New refunds section' });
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
    '30 Nov 2026 · Accepted: terms of 29 Nov 2026, privacy page of 30 Nov 2026 · at sign-up',
    // A record from before the split stays as it was.
    '29 Nov 2026 · Terms of 29 Nov 2026 accepted · at sign-up',
  ]);
});
