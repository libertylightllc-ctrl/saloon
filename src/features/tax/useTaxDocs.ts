/**
 * Credit notes and full tax invoices (brief B6, B9): printed or shared from the copy the database froze with them,
 * like receipts.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { SALE_WITH_STAFF } from '@/features/sales/api';
import { keys } from '@/features/live/useLiveSync';
import { shareReceipt } from '@/features/sales/receipt';
import { paperOf } from '@/features/sales/receiptPaper';
import { receiptLogo } from '@/features/settings/logo';
import { asJson, supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';

import { printCreditNote, printReceipt, type SnapshotSale } from './printDoc';
import type { DocLook } from './receiptDocRender';
import { snapshotOf, type ReceiptSnapshot } from './snapshot';

/** The branch's paper, logo and ink for a printed document. */
function useLook() {
  const theme = useTheme();
  const { branch } = useWorkspace();
  const client = useQueryClient();
  return async (): Promise<Omit<DocLook, 'qr'>> => ({
    paper: paperOf(branch.settings),
    logo: await receiptLogo(client, branch.logo_path),
    ink: theme.colors.text,
    muted: theme.colors.textSecondary,
    line: theme.colors.divider,
  });
}

/** Shares (phones) or prints (web) a refund's credit note. */
export function useShareCreditNote() {
  const { t } = useTranslation();
  const look = useLook();
  return useMutation({
    mutationFn: async (refund: { tax_snapshot: unknown; created_at: string }) => {
      const snap = snapshotOf(refund.tax_snapshot);
      if (!snap || snap.kind !== 'credit_note') return;
      const printed = await printCreditNote(snap, refund.created_at, await look());
      await shareReceipt(printed.html, t('receipt.creditNote'), printed.page);
    },
  });
}

export interface TaxInvoiceInput {
  sale_id: string;
  customer_name: string;
  customer_address?: string;
  customer_tax_id?: string;
  customer_state?: string;
  customer_contact?: string;
  payment_terms?: string;
}

/** Issues a full tax invoice (a new version each time; amounts never change), then prints or shares it. */
export function useIssueTaxInvoice() {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const client = useQueryClient();
  const look = useLook();
  return useMutation({
    mutationFn: async (input: TaxInvoiceInput) => {
      const { data, error } = await supabase.rpc('issue_tax_invoice', { p: asJson(input) });
      if (error) throw error;
      const snap = snapshotOf((data as { snapshot?: unknown } | null)?.snapshot);
      const sale = await supabase.from('sales').select(SALE_WITH_STAFF).eq('id', input.sale_id).single();
      if (sale.error) throw sale.error;
      if (snap && snap.kind !== 'credit_note') {
        const printed = await printReceipt(snap as ReceiptSnapshot, sale.data as unknown as SnapshotSale, await look());
        await shareReceipt(printed.html, t('receipt.taxInvoice'), printed.page);
      }
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.sales(branch.id) }),
  });
}
