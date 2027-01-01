/**
 * Who is responsible for the app (full update, Phase 5): the operator once the owner sets one, named with the address to
 * write to — never a company claim; the terms: free to start, per branch, three billing lengths and the pilot.
 */
import { screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { LegalScreen } from './LegalScreen';

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => false }),
  usePathname: () => '/terms',
}));
jest.mock('@/config/site', () => ({ site: { operatorName: 'Example Operator' } }));
// Console → Settings → Company (still-open brief of 29 Nov 2026, Part 1.2): none set unless a test sets one.
let mockCompany: Record<string, string> | undefined;
jest.mock('@/features/company/api', () => ({ useSiteCompany: () => ({ data: mockCompany }) }));
// The dates from the server: not read unless a test sets them, so the built-in ones show.
let mockDates: { terms: string; privacy: string } | undefined;
jest.mock('@/features/legal/consents', () => ({ useLegalDates: () => ({ data: mockDates }) }));
beforeEach(() => {
  mockDates = undefined;
  mockCompany = undefined;
});
// The bottom sheet's animation library does not load in tests; this page has no sheet.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

it('the privacy policy names who is responsible for the app and where to write', async () => {
  await renderInApp(<LegalScreen kind="privacy" />);
  expect(screen.getByTestId('legal-who')).toHaveTextContent(
    'Example Operator is responsible for Saloqo (“we”), the app and the website at www.saloqo.com. You can reach us at hello@saloqo.com.',
  );
  expect(screen.getByText(/Federal Decree-Law No. 45 of 2021/)).toBeTruthy();
});

it('the privacy policy says what a booking keeps: reminders and when they are deleted, marks, the cancellation policy', async () => {
  await renderInApp(<LegalScreen kind="privacy" />);
  expect(screen.getByText('When You Book With A Salon')).toBeTruthy();
  expect(screen.getByText(/the address your browser gives us .* your language, .* which reminder was sent/)).toBeTruthy();
  expect(screen.getByText(/deleted one day after the visit/)).toBeTruthy();
  expect(screen.getByText(/only the owner and managers see the reason/)).toBeTruthy();
  expect(screen.getByText(/We keep the words of that day, and when you ticked them/)).toBeTruthy();
});

it('the privacy policy says what page counts, error reports and support messages hold, who sees them and for how long', async () => {
  await renderInApp(<LegalScreen kind="privacy" />);
  expect(screen.getByText(/Private links \(a booking, .*\) are left out: only the kind of page is counted/)).toBeTruthy();
  expect(screen.getByText(/Only Saloqo’s administrators read them\. An AI assistant, run for us by another company/)).toBeTruthy();
  expect(screen.getByText(/Error reports are deleted after 90 days/)).toBeTruthy();
  expect(screen.getByText(/Support messages stay until you delete your account/)).toBeTruthy();
});

it('the terms: free to start, three plans per branch for 3, 6 or 12 months before tax, the pilot; no 7-day trial', async () => {
  await renderInApp(<LegalScreen kind="terms" />);
  expect(screen.getByText(/three plans, Starter, Advanced and Team/)).toBeTruthy();
  expect(screen.getByText(/3 months, 6 months \(10% off\) or 12 months \(20% off\)/)).toBeTruthy();
  expect(screen.getByText(/prices exclude VAT, GST and other taxes/)).toBeTruthy();
  expect(screen.getByText(/in More → Plan & Billing/)).toBeTruthy();
  expect(screen.getByText('The Pilot')).toBeTruthy();
  expect(screen.queryByText(/7 days/)).toBeNull();
});

it('no "Who We Are" line while no company is set', async () => {
  await renderInApp(<LegalScreen kind="terms" />);
  expect(screen.queryByTestId('legal-operator')).toBeNull();
});

it('"Who We Are": the company from Console → Settings → Company, its address and support email (Part 1.2)', async () => {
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
  await renderInApp(<LegalScreen kind="privacy" />);
  expect(screen.getByTestId('legal-operator')).toHaveTextContent(
    'Saloqo is operated by Cedar Labs FZ-LLC, a free zone company registered in Example Free Zone, Dubai, United Arab Emirates (licence no. CL-0001).' +
      'Address: Office 1, Building A, Example Free Zone, Dubai',
  );
  expect(screen.getByTestId('legal-who')).toHaveTextContent(/^Cedar Labs FZ-LLC is responsible for Saloqo/);
  expect(screen.getByText(/Questions or requests, including about your data: help@cedarlabs\.example\./)).toBeTruthy();
});

it('each page has its own "Last updated" (owner, 30 Dec 2026)', async () => {
  mockDates = { terms: '2026-12-29', privacy: '2027-01-15' };
  await renderInApp(<LegalScreen kind="terms" />);
  expect(screen.getByText('Last updated 29 December 2026')).toBeTruthy();
  await renderInApp(<LegalScreen kind="privacy" />);
  expect(screen.getByText('Last updated 15 January 2027')).toBeTruthy();
});
