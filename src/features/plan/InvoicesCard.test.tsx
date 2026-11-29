/**
 * Plan & billing → Invoices (console Part 2.2): each plan payment's invoice, newest first, "Void" or "Test" when it is
 * one, and Download makes the PDF. The server checks who reads them (supabase/tests/107_plan_invoices.test.sql).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { Invoice } from './invoiceApi';
import { InvoicesCard } from './InvoicesCard';

const mockPdf = jest.fn((_html: string, _title: string) => Promise.resolve());
let mockRows: Invoice[] = [];
jest.mock('@/lib/exportFile', () => ({
  ...jest.requireActual('@/lib/exportFile'),
  sharePdf: (html: string, title: string) => mockPdf(html, title),
}));
jest.mock('./invoiceApi', () => ({
  useMyInvoices: () => ({ isPending: false, isError: false, error: null, refetch: jest.fn(), data: mockRows }),
}));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

const base: Invoice = {
  id: 'i-1',
  event_id: 'e-1',
  business_id: 'b-1',
  number: 'SLQ-2026-0002',
  series: 'SLQ',
  issued_on: '2026-11-29',
  months: 6,
  period_from: '2026-11-29',
  period_to: '2027-05-28',
  amount_minor: 27000,
  currency: 'AED',
  method: 'bank',
  tax_mode: 'none',
  tax_rate_bps: null,
  net_minor: 27000,
  tax_minor: 0,
  seller: {
    company_name: 'Cedar Labs FZ-LLC',
    company_name_ar: '',
    company_type: '',
    company_authority: '',
    licence_number: '',
    company_address: '',
    company_address_ar: '',
    company_trn: '',
    support_email: '',
  },
  buyer: { salon: 'Palm Salon', code: 'palm22', country_code: 'AE', legal_name: '', address: '', trn: '', tax_id_label: '' },
  paid_at: '2026-11-29T08:00:00Z',
  void: false,
};

warmUpRendering();

// Download is a mutation: it needs a query client (the list itself is mocked).
const card = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })}>
    <InvoicesCard businessId="b-1" />
  </QueryClientProvider>
);

beforeEach(() => mockPdf.mockClear());

it('lists each invoice with its date, amount and length, and marks a void one', async () => {
  mockRows = [base, { ...base, id: 'i-0', event_id: 'e-0', number: 'SLQ-2026-0001', months: 1, amount_minor: 5000, void: true }];
  await renderInApp(card());
  expect(screen.getByTestId('invoice-SLQ-2026-0002')).toHaveTextContent(/29 Nov 2026 · AED.270\.00 · 6 months/);
  expect(screen.getByTestId('invoice-SLQ-2026-0001')).toHaveTextContent(/Void/);
  expect(screen.getByTestId('invoice-SLQ-2026-0002')).not.toHaveTextContent(/Void/);
});

it('Download makes the invoice’s PDF', async () => {
  mockRows = [base];
  await renderInApp(card());
  await act(async () => fireEvent.press(screen.getByTestId('invoice-download-SLQ-2026-0002')));
  expect(mockPdf).toHaveBeenCalledTimes(1);
  const [html, title] = mockPdf.mock.calls[0]!;
  expect(title).toBe('Invoice SLQ-2026-0002');
  expect(html).toContain('SLQ-2026-0002');
  expect(html).toContain('Paid by bank transfer on 29 Nov 2026');
});

it('no payments yet: says where invoices will come', async () => {
  mockRows = [];
  await renderInApp(card());
  expect(screen.getByTestId('plan-invoices-empty')).toHaveTextContent('No invoices yet. Each plan payment gets one here, to download as a PDF.');
});
