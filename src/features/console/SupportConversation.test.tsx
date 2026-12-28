/**
 * A support conversation in the console (owner's brief, Part E): its status with a reason asked for while nobody has
 * answered (E1), saved replies filled in with who wrote, Reply on WhatsApp only with their OK and kept before WhatsApp
 * opens, and internal notes (E3). Pending work of 28 Nov, Part 1: WhatsApp opens with a greeting in their language,
 * says why it can't be used, and a conversation can be marked as a test with a reason.
 */
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Linking } from 'react-native';

import type { AdminSupportThread, SupportThreadRow } from '@/features/support/adminApi';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SupportConversation } from './SupportConversation';

const row: SupportThreadRow = {
  id: 'th-1',
  status: 'open',
  created_at: '2026-11-27T08:00:00Z',
  last_message_at: '2026-11-27T08:00:00Z',
  last_from: 'user',
  unread: 1,
  who: 'Layla',
  email: 'layla@palm.test',
  salon: 'Palm Salon',
  salon_code: 'palm22',
  role: 'owner',
  context: {},
  preview: 'My receipts print blank.',
  handover: true,
  stage: 'waiting_team',
  stage_at: '2026-11-27T08:05:00Z',
  first_asked_at: '2026-11-27T08:00:00Z',
  first_reply_at: null,
  round_asked_at: null,
  round_reply_at: null,
  test: false,
  rating: null,
};
let mockThread: AdminSupportThread;
const mockWhatsApp = jest.fn();
const mockSetStage = jest.fn();
const mockNote = jest.fn();
const mockSetTest = jest.fn();
const mockReply = jest.fn();
const query = (data: unknown) => ({ data, isPending: false, isError: false, error: null, refetch: jest.fn() });
const mutation = (fn: jest.Mock) => ({
  mutate: (v: unknown, o?: { onSuccess?: () => void }) => {
    fn(v);
    o?.onSuccess?.();
  },
  mutateAsync: async (v: unknown) => fn(v),
  isPending: false,
  error: null,
  variables: undefined,
});
// The bottom sheet's animation library does not load in tests; this view has no sheet of its own.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/support/adminApi', () => ({
  useSupportThreadAdmin: () => query(mockThread),
  useSupportReply: () => mutation(mockReply),
  useSupportWhatsApp: () => mutation(mockWhatsApp),
  useSupportSetStage: () => mutation(mockSetStage),
  useSupportNote: () => mutation(mockNote),
  useSupportSetTest: () => mutation(mockSetTest),
  useSavedReplies: () =>
    query([{ id: 'r-1', title: 'Receipts', body: 'Hi {name}, thanks for writing from {salon}.', updated_at: '' }]),
  useSaveReply: () => mutation(jest.fn()),
  useRemoveSavedReply: () => mutation(jest.fn()),
}));

warmUpRendering();

beforeEach(() => {
  mockThread = {
    id: 'th-1',
    status: 'open',
    stage: 'waiting_team',
    whatsapp: '+971501234567',
    phone_no_ok: false,
    language: 'en',
    test: false,
    test_salon: false,
    test_note: null,
    last_rating: null,
    rated_at: null,
    messages: [{ id: 'm-1', author: 'user', body: 'My receipts print blank.', created_at: '2026-11-27T08:00:00Z' }],
    notes: [{ id: 'n-1', author: 'Sara', body: 'Star TSP100 printer', created_at: '2026-11-27T08:10:00Z' }],
  } as AdminSupportThread;
  mockWhatsApp.mockReset().mockResolvedValue('+971501234567');
  mockSetStage.mockReset();
  mockNote.mockReset();
  mockSetTest.mockReset();
  mockReply.mockReset();
});

it('shows the status and how long it has waited, and asks for a reason to mark it solved', async () => {
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  expect(screen.getByTestId('console-support-stage')).toHaveTextContent(/Waiting For You.*No reply from a person yet.*Waiting/);
  await fireEvent.press(screen.getByTestId('console-support-to-solved'));
  expect(mockSetStage).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('console-support-reason'), 'Fixed by phone');
  await fireEvent.press(screen.getByTestId('console-support-reason-confirm'));
  expect(mockSetStage).toHaveBeenCalledWith({ thread: 'th-1', stage: 'solved', reason: 'Fixed by phone' });
});

it('a saved reply goes into the message box with the name and salon filled in', async () => {
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('console-saved-Receipts'));
  expect(screen.getByTestId('console-support-input').props.value).toBe('Hi Layla, thanks for writing from Palm Salon.');
});

it('replies on WhatsApp: the answer is kept first, then WhatsApp opens with a greeting and it', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('console-support-input'), 'Please send a photo of the receipt');
  await act(async () => fireEvent.press(screen.getByTestId('console-support-whatsapp')));
  expect(mockWhatsApp).toHaveBeenCalledWith({ thread: 'th-1', body: 'Please send a photo of the receipt' });
  const text = 'Hello Layla,\n\nThis is Saloqo support, about Palm Salon.\n\nPlease send a photo of the receipt';
  expect(open).toHaveBeenCalledWith(`https://wa.me/971501234567?text=${encodeURIComponent(text)}`);
  expect(screen.getByTestId('console-support-input').props.value).toBe('');
});

it('WhatsApp can open with only the greeting, before an answer is typed', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  await act(async () => fireEvent.press(screen.getByTestId('console-support-whatsapp')));
  expect(mockWhatsApp).toHaveBeenCalledWith({ thread: 'th-1', body: '' });
  const text = 'Hello Layla,\n\nThis is Saloqo support, about Palm Salon.';
  expect(open).toHaveBeenCalledWith(`https://wa.me/971501234567?text=${encodeURIComponent(text)}`);
});

it('a number without a WhatsApp OK says so', async () => {
  mockThread = { ...mockThread, whatsapp: null, phone_no_ok: true };
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  expect(screen.queryByTestId('console-support-whatsapp')).toBeNull();
  expect(screen.getByTestId('console-support-no-whatsapp')).toHaveTextContent(/did not say WhatsApp is OK/i);
});

it('marks a conversation as a test, with a reason', async () => {
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('console-support-test'));
  expect(screen.getByTestId('console-support-test-confirm')).toBeDisabled();
  await fireEvent.changeText(screen.getByTestId('console-support-test-reason'), 'Our own test');
  await fireEvent.press(screen.getByTestId('console-support-test-confirm'));
  expect(mockSetTest).toHaveBeenCalledWith({ thread: 'th-1', test: true, reason: 'Our own test' });
});

it('a test salon’s conversation is always a test: nothing to mark', async () => {
  mockThread = { ...mockThread, test: true, test_salon: true };
  await renderInApp(<SupportConversation row={{ ...row, test: true, rating: 'down' }} onDone={jest.fn()} />);
  expect(screen.queryByTestId('console-support-test')).toBeNull();
  expect(screen.getByTestId('console-support-test-salon')).toBeOnTheScreen();
  expect(screen.getByTestId('console-support-stage')).toHaveTextContent(/Test/);
});

it('no number, no WhatsApp button; the internal notes show who wrote them', async () => {
  mockThread = { ...mockThread, whatsapp: null };
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  expect(screen.queryByTestId('console-support-whatsapp')).toBeNull();
  expect(screen.getByTestId('console-support-no-whatsapp')).toHaveTextContent(/no WhatsApp number/i);
  expect(screen.getByTestId('console-support-notes')).toHaveTextContent(/Only platform owners see these.*Sara.*Star TSP100 printer/);
  await fireEvent.changeText(screen.getByTestId('console-support-note-input'), 'Asked for a photo');
  await fireEvent.press(screen.getByTestId('console-support-note-add'));
  expect(mockNote).toHaveBeenCalledWith({ thread: 'th-1', body: 'Asked for a photo' });
});

it('Reply And Close sends the answer and closes the conversation in one step, beside Send', async () => {
  await renderInApp(<SupportConversation row={row} onDone={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('console-support-input'), 'Sale → Sell Package → Checkout.');
  await fireEvent.press(screen.getByTestId('console-support-send-close'));
  expect(mockReply).toHaveBeenCalledWith({ thread: 'th-1', body: 'Sale → Sell Package → Checkout.', close: true });
  expect(screen.getByText('Reply And Close')).toBeTruthy();
});

it('still says "Moved to Solved" when the refreshed list takes the conversation off the screen first', async () => {
  let saved: () => void = () => undefined;
  mockSetStage.mockImplementation(() => new Promise<void>((done) => (saved = done)));
  let leave: () => void = () => undefined;
  function Inbox() {
    const [open, setOpen] = useState(true);
    leave = () => setOpen(false);
    return open ? <SupportConversation row={{ ...row, stage: 'waiting_salon' }} onDone={jest.fn()} /> : null;
  }
  await renderInApp(<Inbox />);
  await fireEvent.press(screen.getByTestId('console-support-to-solved'));
  await act(async () => leave());
  expect(screen.queryByTestId('console-support-stage')).toBeNull();
  await act(async () => saved());
  expect(screen.getByText('Moved to Solved')).toBeOnTheScreen();
});
