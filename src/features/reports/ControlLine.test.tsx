/** The Control Summary's days: every one still to be counted, and those that need no close (A–Z check, 25 Dec 2026, point 4). */
import type { UseQueryResult } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { DayNoteRow, OwnerControl } from './api';
import { ControlLine } from './ControlLine';

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ role: 'owner' }) }));
warmUpRendering();

const note = (day: string, over: Partial<DayNoteRow> = {}): DayNoteRow => ({ day, state: 'no_cash', counted_with: null, card_minor: 0, wallet_minor: 0, gift_card_minor: 0, deposit_minor: 0, ...over });
const show = (over: Partial<OwnerControl>) =>
  renderInApp(
    <ControlLine
      query={{
        data: { last_close_date: '2026-12-21', last_close_variance_minor: -120_911, unclosed_days: [], day_notes: [], supplier_owed_minor: 0, low_items: 0, compliance_issues: null, ...over },
      } as UseQueryResult<OwnerControl>}
    />,
  );

it('names every day still to be counted, oldest first', async () => {
  await show({ unclosed_days: ['2026-12-24', '2026-12-23', '2026-12-19', '2026-12-18', '2026-12-17'] });
  expect(screen.getByText('5 days not closed: 17 Dec, 18 Dec, 19 Dec, 23 Dec, 24 Dec')).toBeTruthy();
});

it('a day without cash says how it was paid; days counted later are named together', async () => {
  await show({
    day_notes: [
      note('2026-12-22', { card_minor: 32_000, gift_card_minor: 5_000 }),
      note('2026-12-12', { state: 'counted_with', counted_with: '2026-12-14' }), note('2026-12-11', { state: 'counted_with', counted_with: '2026-12-14' }),
    ],
  });
  expect(screen.getByText(/^22 Dec: no cash, nothing to count · Card .*320\.00 · Gift Card .*50\.00$/)).toBeTruthy();
  expect(screen.getByText('11 Dec, 12 Dec: counted with 14 Dec')).toBeTruthy();
  expect(screen.queryByTestId('report-control-all')).toBeNull();
});

it('many quiet days: the latest three, then all of them', async () => {
  await show({ day_notes: ['22', '20', '18', '16', '15'].map((d) => note(`2026-12-${d}`, { card_minor: 1_000 })) });
  expect(screen.queryByText(/^16 Dec/)).toBeNull();
  await act(async () => void fireEvent.press(screen.getByTestId('report-control-all')));
  expect(screen.getByText(/^16 Dec/)).toBeTruthy();
  expect(screen.getByText(/^15 Dec/)).toBeTruthy();
});

it('no close yet is neither good nor bad: a grey dot; a balanced close keeps its green one', async () => {
  const view = await show({ last_close_date: null, last_close_variance_minor: null });
  expect(screen.getByText('No cash close yet')).toBeTruthy();
  expect(screen.getByTestId('report-control-quiet')).toBeTruthy();
  await view.unmount();
  await show({ last_close_variance_minor: 0 });
  expect(screen.queryByTestId('report-control-quiet')).toBeNull();
});
