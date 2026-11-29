/**
 * Invoices for plan payments (still-open console brief of 29 Nov 2026, Part 2.2): one per recorded payment with an
 * amount, numbered SLQ-<year>-<n> (TEST-<year>-<n> for test salons and Creem test cards), as it was issued. The salon's
 * owner reads its own in Plan & billing; platform owners read every salon's in the console.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** Saloqo's company as on the invoice (Settings → Company). Empty text: not given. */
export interface InvoiceSeller {
  company_name: string;
  company_name_ar: string;
  company_type: string;
  company_authority: string;
  licence_number: string;
  company_address: string;
  company_address_ar: string;
  company_trn: string;
  support_email: string;
}

/** The salon as on the invoice: its name, and its first branch's legal name, address and TRN. */
export interface InvoiceBuyer {
  salon: string;
  code: string;
  country_code: string;
  legal_name: string;
  address: string;
  trn: string;
  tax_id_label: string;
}

export interface Invoice {
  id: string;
  event_id: string;
  business_id: string;
  number: string;
  series: 'SLQ' | 'TEST';
  issued_on: string;
  months: number | null;
  period_from: string | null;
  period_to: string | null;
  /** What was paid, VAT included. */
  amount_minor: number;
  currency: string;
  method: 'card' | 'bank' | 'other';
  /** creem: Creem is the merchant of record; vat: VAT inside the amount; none: no VAT (not registered). */
  tax_mode: 'creem' | 'vat' | 'none';
  tax_rate_bps: number | null;
  net_minor: number;
  tax_minor: number;
  seller: InvoiceSeller;
  buyer: InvoiceBuyer;
  paid_at: string;
  /** The payment was marked Void (or no longer counts): the invoice keeps its number and says VOID. */
  void: boolean;
  /** Refunds of the payment (Part 2.4), first one first; the invoice itself never changes. */
  refunded_minor?: number;
  refunds?: { amount_minor: number; on: string; reason: string }[];
}

const asInvoices = (data: unknown): Invoice[] =>
  ((data ?? []) as Invoice[]).map((i) => ({
    ...i,
    amount_minor: Number(i.amount_minor),
    net_minor: Number(i.net_minor),
    tax_minor: Number(i.tax_minor),
  }));

/** The salon's invoices, newest first (owners only; the server checks). */
export function useMyInvoices(businessId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['plan', 'invoices', businessId],
    enabled: Boolean(businessId) && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_invoices', { p_business: businessId! });
      if (error) throw error;
      return asInvoices(data);
    },
  });
}

/** Every salon's invoices, or one salon's, newest first (platform owners only; the server checks). */
export function useAdminInvoices(businessId?: string) {
  return useQuery({
    queryKey: ['platform', 'invoices', businessId ?? 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_invoices', businessId ? { p_business: businessId } : {});
      if (error) throw error;
      return asInvoices(data);
    },
  });
}
