/**
 * Receipt mode "WhatsApp": the receipt as a WhatsApp message to the customer's number (wa.me opens WhatsApp
 * with the text filled in; the cashier presses send). No number → WhatsApp asks whom to send it to.
 */
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { brand } from '@/config/brand';
import { dialCodeOf } from '@/lib/countries';
import { supabase } from '@/lib/supabase';
import { isReceiptSnapshot, printReceipt, type SnapshotSale } from '@/features/tax/printDoc';
import { snapshotOf } from '@/features/tax/snapshot';
import { neutrals } from '@/theme';

import { SALE_WITH_STAFF, type SaleDetail } from './api';
import { sellerLines } from './seller';
import { receiptPageLinks, receiptReviewLink } from './reviewAsk';
import { receiptLabels } from './useReceipt';
import { receiptText, waNumber } from './whatsappText';

export function useWhatsAppReceipt() {
  const { t, i18n } = useTranslation();
  const { business, branch } = useWorkspace();
  return useMutation({
    mutationFn: async (saleId: string) => {
      const { data, error } = await supabase
        .from('sales')
        .select(`${SALE_WITH_STAFF}, customers(phone)`)
        .eq('id', saleId)
        .single();
      if (error) throw error;
      const sale = data as unknown as SaleDetail & { customers: { phone: string | null } | null };
      const link = `${brand.website}/r/${sale.receipt_token}`;
      const snap = snapshotOf((sale as { tax_snapshot?: unknown }).tax_snapshot);
      // The Google review line ends the message when this sale's receipt carries it (decided once, then kept).
      const [review, links] = isReceiptSnapshot(snap)
        ? await Promise.all([receiptReviewLink(saleId), receiptPageLinks(saleId)])
        : [null, null];
      const text = isReceiptSnapshot(snap)
        ? (await printReceipt(snap, sale as unknown as SnapshotSale, { ink: neutrals.ink, muted: neutrals.ink, line: neutrals.ink }, { key: 'receipt.pdfLine', url: link }, review, links)).text
        : receiptText(
        sale,
        {
          businessName: business.name,
          branchName: branch.name,
          timeZone: business.timezone,
          language: i18n.language,
          trn: sale.vat_mode === 'on' ? branch.trn : null,
          ...sellerLines({ business, branch }),
          link,
        },
        { ...receiptLabels(t, sale), pdf: t('receipt.pdfLine') },
      );
      const to = waNumber(sale.customers?.phone, dialCodeOf(business.country_code));
      await Linking.openURL(`https://wa.me/${to}?text=${encodeURIComponent(text)}`);
    },
  });
}
