/**
 * Help & support, Part E4 of the owner's console brief: "Chat with us on WhatsApp" when the team has a WhatsApp number,
 * its message naming the salon and its code; hidden without a number. Pending work of 28 Nov, 1.3: once the team marks
 * the conversation Solved, "Did this solve it? 👍 / 👎", and what the answer means.
 */
import type { SupportThread } from './api';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { SupportScreen } from './SupportScreen';

let mockHasWhatsApp = true;
// Console → Settings → Company (still-open brief of 29 Nov 2026, Part 1.2): none set unless a test sets one.
let mockCompany: Record<string, string> | undefined;
jest.mock('@/features/company/api', () => ({ useSiteCompany: () => ({ data: mockCompany }) }));
const mockRate = jest.fn();
let mockThread: SupportThread = { id: null, status: 'open', messages: [] };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => false }),
  usePathname: () => '/support',
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1', name: 'Palm Salon', code: 'palm22' }, role: 'owner' }),
}));
jest.mock('@/features/landing/contact', () => ({
  useContact: () => ({
    hasWhatsApp: mockHasWhatsApp,
    whatsappUrl: (text: string) => `https://wa.me/971501234567?text=${encodeURIComponent(text)}`,
  }),
}));
jest.mock('./api', () => ({
  useSupportMine: () => ({
    data: mockThread,
    isPending: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
  useSupportSend: () => ({ mutate: jest.fn(), isPending: false, error: null }),
  useSupportRate: () => ({ mutate: mockRate, isPending: false, error: null }),
}));
jest.mock('./faqAudience', () => ({ useMemberFaq: () => ({ asker: 'owner', plans: false, billing: false, price: null }) }));
jest.mock('./CommonQuestions', () => ({ CommonQuestions: () => null }));

warmUpRendering();

beforeEach(() => {
  mockHasWhatsApp = true;
  mockCompany = undefined;
  mockThread = { id: null, status: 'open', messages: [] };
  mockRate.mockReset();
});

const solved = (over: Partial<SupportThread> = {}): SupportThread => ({
  id: 't-1',
  status: 'open',
  stage: 'solved',
  ask_rating: true,
  rating: null,
  messages: [{ id: 'm-1', author: 'support', body: 'Turn the printer off and on.', created_at: '2026-11-28T08:00:00Z' }],
  ...over,
});

it('asks "Did this solve it?" once the team marks it solved, and sends the answer', async () => {
  mockThread = solved();
  await renderInApp(<SupportScreen />);
  expect(screen.getByTestId('support-rate')).toHaveTextContent(/Did this solve it\?/);
  await act(async () => fireEvent.press(screen.getByTestId('support-rate-down')));
  expect(mockRate).toHaveBeenCalledWith({ thread: 't-1', rating: 'down' });
});

it('after a 👎: what to do when it is not solved', async () => {
  mockThread = solved({ ask_rating: false, rating: 'down' });
  await renderInApp(<SupportScreen />);
  expect(screen.queryByTestId('support-rate')).toBeNull();
  expect(screen.getByTestId('support-rated')).toHaveTextContent(/Tell us below what is still wrong/);
});

it('after a 👍: thanks', async () => {
  mockThread = solved({ ask_rating: false, rating: 'up' });
  await renderInApp(<SupportScreen />);
  expect(screen.getByTestId('support-rated')).toHaveTextContent('Thanks for telling us.');
});

it('does not ask while the conversation is not solved', async () => {
  mockThread = solved({ stage: 'waiting_team', ask_rating: false });
  await renderInApp(<SupportScreen />);
  expect(screen.queryByTestId('support-rate')).toBeNull();
  expect(screen.queryByTestId('support-rated')).toBeNull();
});

it('opens WhatsApp with a message that names the salon and its code', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await renderInApp(<SupportScreen />);
  expect(screen.getByTestId('support-whatsapp')).toHaveTextContent('Chat with us on WhatsApp');
  await act(async () => fireEvent.press(screen.getByTestId('support-whatsapp')));
  expect(open).toHaveBeenCalledWith(
    `https://wa.me/971501234567?text=${encodeURIComponent('Hi Saloqo, I need help with the app. Salon: Palm Salon (palm22)')}`,
  );
});

it('is not there when the team has no WhatsApp number', async () => {
  mockHasWhatsApp = false;
  await renderInApp(<SupportScreen />);
  expect(screen.queryByTestId('support-whatsapp')).toBeNull();
});

it('no company line while none is set', async () => {
  await renderInApp(<SupportScreen />);
  expect(screen.queryByTestId('support-company')).toBeNull();
});

it('names the company under it, with the support hours, phone and email (Part 1.2)', async () => {
  mockCompany = {
  company_name: 'Cedar Labs FZ-LLC',
  company_name_ar: '',
  company_type: 'free zone company',
  company_authority: 'Example Free Zone',
  licence_number: 'CL-0001',
  company_address: 'Office 1, Building A, Example Free Zone, Dubai',
  company_address_ar: '',
  support_email: 'help@cedarlabs.example',
  support_phone: '+97141234567',
  support_hours: 'Sun–Thu 9:00–18:00',
};
  await renderInApp(<SupportScreen />);
  expect(screen.getByTestId('support-company')).toHaveTextContent(
    'Saloqo by Cedar Labs FZ-LLC Support hours: Sun–Thu 9:00–18:00 Phone: +97141234567 Email: help@cedarlabs.example',
  );
});
