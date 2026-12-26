import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { receiptLogo } from '@/features/settings/logo';
import { isReceiptSnapshot, printReceipt, type SnapshotSale } from '@/features/tax/printDoc';
import {
  customerWord,
  discountLabel,
  lineBenefit,
  lineName,
  type NamedLine,
  type DiscountPart,
  type Say,
} from '@/features/tax/receiptBenefits';
import type { Translate } from '@/features/tax/receiptDoc';
import { snapshotOf } from '@/features/tax/snapshot';
import { isLanguage, isRtlLanguage, taxDisplayName } from '@/lib/i18n';
import { formatBps } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';

import { SALE_WITH_STAFF, type SaleDetail } from './api';
import { receiptHtml, receiptPage, shareReceipt } from './receipt';
import { receiptPageLinks, receiptReviewLink } from './reviewAsk';
import { paperOf } from './receiptPaper';
import { saudiReceiptQr, sellerLines } from './seller';

/** Loads the sale and shares (phones) or prints (web) its receipt. */
export function useShareReceipt() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { business, branch } = useWorkspace();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (saleId: string) => {
      const { data, error } = await supabase
        .from('sales')
        .select(SALE_WITH_STAFF)
        .eq('id', saleId)
        .single();
      if (error) throw error;
      const sale = data as unknown as SaleDetail;
      const logo = await receiptLogo(client, branch.logo_path);
      const look = {
        paper: paperOf(branch.settings),
        logo,
        ink: theme.colors.text,
        muted: theme.colors.textSecondary,
        line: theme.colors.divider,
      };
      // Sales with tax by country print from their frozen copy, in the salon's receipt language(s).
      const snap = snapshotOf((sale as { tax_snapshot?: unknown }).tax_snapshot);
      if (isReceiptSnapshot(snap)) {
        // The Google review line, when this sale's receipt carries it (decided once, then kept).
        const [review, links] = await Promise.all([
          receiptReviewLink(saleId),
          receiptPageLinks(saleId),
        ]);
        const printed = await printReceipt(
          snap,
          sale as unknown as SnapshotSale,
          look,
          null,
          review,
          links,
        );
        await shareReceipt(printed.html, t('sale.shareReceipt'), printed.page);
        return;
      }
      const ctx = {
        businessName: business.name,
        branchName: branch.name,
        address: branch.address,
        phone: branch.phone,
        trn: sale.vat_mode === 'on' ? branch.trn : null,
        ...sellerLines({ business, branch }),
        qr: saudiReceiptQr({ business, branch }, sale),
        logo,
        paper: paperOf(branch.settings),
        timeZone: business.timezone,
        language: i18n.language,
        rtl: isLanguage(i18n.language) && isRtlLanguage(i18n.language),
        ink: theme.colors.text,
        muted: theme.colors.textSecondary,
        line: theme.colors.divider,
        labels: receiptLabels(t, sale),
      };
      await shareReceipt(receiptHtml(sale, ctx), t('sale.shareReceipt'), receiptPage(sale, ctx));
    },
  });
}

/**
 * The receipt's words in the reader's language. `terms`: the tax's words when they are not the signed-in salon's
 * (the receipt link page, which anyone may open). Release 3.1: how each line was paid and the discount by what it was.
 */
export function receiptLabels(
  t: TFunction,
  sale: {
    vat_mode: string;
    tax_inclusive: boolean;
    tax_rate_bps: number;
    tax2_name: string | null;
    tax2_rate_bps: number;
    branches?: { mode: string } | null;
  },
  terms?: { tax: string; taxId: string },
) {
  // Keys built at run time, as in printDoc's docWords.
  const tr = t as unknown as Translate;
  const say: Say = (key, values) => tr(key, values?.(false));
  return {
    benefitOf: (l: { kind?: string | null; benefit?: string | null }) => lineBenefit(l, say),
    nameOf: (l: NamedLine) => lineName(l, say),
    discountOf: (p: DiscountPart) => discountLabel(p, say),
    title: t(sale.vat_mode === 'on' ? 'receipt.taxInvoice' : 'receipt.receipt'),
    sale: t('receipt.sale'),
    customer: t(customerWord(sale)),
    staff: t('receipt.staff'),
    subtotal: t('sale.subtotal'),
    discount: t('sale.discount'),
    vat: t(sale.tax_inclusive ? 'receipt.vatIncluded' : 'receipt.vatAdded', {
      rate: formatBps(sale.tax_rate_bps),
      ...terms,
    }),
    /** The second tax beside the first ("PST (7%)"), when the sale had one. */
    vat2:
      sale.tax2_name && sale.tax2_rate_bps > 0
        ? t(sale.tax_inclusive ? 'receipt.vatIncluded' : 'receipt.vatAdded', {
            tax: taxDisplayName(sale.tax2_name),
            rate: formatBps(sale.tax2_rate_bps),
          })
        : null,
    tip: t('sale.tip'),
    deposit: t('receipt.deposit'),
    total: t('receipt.total'),
    paid: t('receipt.paid'),
    refunded: t('receipt.refunded'),
    trn: t('receipt.trn', terms),
    thanks: t('receipt.thanks'),
    methods: {
      cash: t('sale.methods.cash'),
      card: t('sale.methods.card'),
      wallet: t('sale.methods.wallet'),
    },
  };
}
