/** Profile → Messages from Saloqo (still-open brief of 29 Nov 2026, Part 3.4): WhatsApp and marketing, and the terms. */
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { MyConsents } from './consents';
import { ConsentSection } from './ConsentSection';

let mockMine: MyConsents = {
  terms_version: '2026-11-29',
  accepted_version: '2026-11-29',
  accepted_at: '2026-11-30T08:00:00Z',
  needs_terms: false,
  whatsapp_phone: '+971501234567',
  whatsapp_ok: true,
  whatsapp_at: '2026-11-29T08:00:00Z',
  marketing_ok: false,
  marketing_at: null,
};
const mockSet = jest.fn();
jest.mock('./consents', () => ({
  useMyConsents: () => ({ data: mockMine }),
  useSetConsent: () => ({ mutate: (v: unknown) => mockSet(v), isPending: false, error: null }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('her two choices, each changed with a tap; the terms she accepted', async () => {
  await renderInApp(<ConsentSection timeZone="Asia/Dubai" />);
  expect(screen.getByTestId('profile-consents')).toHaveTextContent(/WhatsApp messages to \+971501234567/);
  expect(screen.getByTestId('profile-consents')).toHaveTextContent(/Yes since 29 Nov 2026/);
  expect(screen.getByTestId('profile-consent-terms')).toHaveTextContent('You accepted the terms of 29 Nov 2026 on 30 Nov 2026.');
  await act(async () => fireEvent(screen.getByTestId('profile-consent-marketing'), 'valueChange', true));
  expect(mockSet).toHaveBeenCalledWith({ kind: 'marketing', granted: true });
});

it('no number: no WhatsApp switch', async () => {
  mockMine = { ...mockMine, whatsapp_phone: null, whatsapp_ok: false };
  await renderInApp(<ConsentSection timeZone="Asia/Dubai" />);
  expect(screen.queryByTestId('profile-consent-whatsapp')).toBeNull();
  expect(screen.getByTestId('profile-consents')).toHaveTextContent(/No mobile number given for WhatsApp messages\./);
});
