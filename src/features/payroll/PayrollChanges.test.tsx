/**
 * Payroll since the work-out (owner's app check A1, 9 Nov 2026): the screen says when it was worked out, how many
 * changes came after (1 change, not "1 changes"), and on an approved month the commission it missed and for whom.
 */
import { screen } from '@testing-library/react-native';

import { setTwelveHourClock } from '@/lib/clock';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { PayrollChanges } from './api';
import { PayrollChangesNote, PayrollStaleBox } from './PayrollChanges';

const base: PayrollChanges = {
  generated_at: '2026-10-25T20:45:00Z', stale: false, changes: 0, missed: [], missed_minor: 0,
  commission_draft_minor: 0, commission_now_minor: 0, net_draft_minor: 100_000, net_now_minor: 100_000,
};

// The shared UI's bottom sheet needs native animation modules the test renderer lacks.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();
beforeEach(() => setTwelveHourClock(false));

it('up to date: only when it was worked out (in the salon’s time)', async () => {
  await renderInApp(<PayrollChangesNote changes={base} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-worked-out')).toHaveTextContent('Worked out 25 Oct, 23:45');
  expect(screen.queryByTestId('payroll-stale')).toBeNull();
  expect(screen.queryByTestId('payroll-missed')).toBeNull();
});

it.each([
  [1, '1 change since this was worked out. Work it out again before approving.'],
  [3, '3 changes since this was worked out. Work it out again before approving.'],
  [0, 'Pay details changed since this was worked out. Work it out again before approving.'],
])('out of date with %i changes: says so, one as one', async (count, text) => {
  await renderInApp(<PayrollStaleBox changes={{ ...base, stale: true, changes: count }} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-stale-title')).toHaveTextContent('Out of date: worked out 25 Oct, 23:45');
  expect(screen.getByTestId('payroll-stale-why')).toHaveTextContent(text);
  // The totals are the same, only who gets what is not: no amounts to show.
  expect(screen.queryByTestId('payroll-stale-amounts')).toBeNull();
});

it('the time is written as the phone is set, as everywhere else in the app', async () => {
  setTwelveHourClock(true);
  const view = await renderInApp(<PayrollStaleBox changes={{ ...base, stale: true, changes: 1 }} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-stale-title')).toHaveTextContent(/worked out 25 Oct, 11:45\sPM$/);
  await view.unmount();
  await renderInApp(<PayrollChangesNote changes={base} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-worked-out')).toHaveTextContent(/^Worked out 25 Oct, 11:45\sPM$/);
});

it('says what the commission is now and in the draft, or the net pay when only that changed', async () => {
  const stale = { ...base, stale: true, changes: 4 };
  const view = await renderInApp(<PayrollStaleBox changes={{ ...stale, commission_now_minor: 36_444, net_now_minor: 136_444 }} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-stale-amounts')).toHaveTextContent(/^Commission is now .*364\.44, here .*0\.00\.$/);
  await view.unmount();
  await renderInApp(<PayrollStaleBox changes={{ ...stale, net_now_minor: 90_000 }} timezone="Asia/Qatar" />);
  expect(screen.getByTestId('payroll-stale-amounts')).toHaveTextContent(/^Net pay is now .*900\.00, here .*1,000\.00\.$/);
});

it('the note under the month leaves out what the warning says', async () => {
  await renderInApp(<PayrollChangesNote changes={{ ...base, stale: true, changes: 1 }} timezone="Asia/Qatar" />);
  expect(screen.queryByTestId('payroll-worked-out')).toBeNull();
});

it('an approved month names the commission it missed', async () => {
  await renderInApp(
    <PayrollChangesNote
      changes={{ ...base, missed: [{ employee_id: 'e1', full_name: 'Yasmin', commission_minor: 1400 }], missed_minor: 1400 }}
      timezone="Asia/Qatar"
    />,
  );
  expect(screen.getByTestId('payroll-missed')).toHaveTextContent(/Commission from sales after 25 Oct, 23:45 isn't included \(.*14\.00\)/);
  expect(screen.getByText(/^Yasmin: .*14\.00$/)).toBeTruthy();
});
