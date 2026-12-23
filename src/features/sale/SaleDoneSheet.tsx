import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { SaleResult } from '@/features/sales/api';
import { useShareReceipt } from '@/features/sales/useReceipt';
import { useWhatsAppReceipt } from '@/features/sales/whatsappReceipt';
import { needsCustomerDetails } from '@/features/tax/documents';
import { benefitNotes } from '@/features/tax/receiptBenefits';
import { TaxInvoiceSheet } from '@/features/tax/TaxInvoiceSheet';
import { useTaxData } from '@/features/tax/useTaxData';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, StatusPill, SuccessCheck, Text } from '@/ui';

export function SaleDoneSheet({
  sale,
  onClose,
}: {
  sale: (SaleResult & { method: string | null }) | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { business, branch } = useWorkspace();
  // What the customer has left (Release 3): "Hair Package: 7 sessions left…", "6 of 10 stamps".
  const left = benefitNotes(sale?.benefits, (key, values) => t(key as 'prepaid.receipt.stamps', values?.(false)) as string, i18n.language, null, (minor) => formatMoney(minor));
  const taxData = useTaxData(business.country_code);
  const [invoicing, setInvoicing] = useState(false);
  // Above the country's amount (Canada $500, the UK £250…), the receipt must carry the customer's details (brief B6).
  const needsDetails =
    sale !== null &&
    needsCustomerDetails(taxData.data?.profile ?? null, sale.mode ?? 'no_tax', sale.total_minor);
  const receiptMode = ((branch.settings ?? {}) as Record<string, unknown>).receipt_mode ?? 'simple';
  const print = useShareReceipt();
  const whatsapp = useWhatsAppReceipt();
  const share = receiptMode === 'whatsapp' ? whatsapp : print;
  return (
    <BottomSheet open={sale !== null} onClose={onClose}>
      {sale ? (
        <View style={styles.done} testID="sale-done">
          <SuccessCheck />
          <Text variant="h3" align="center">
            {t('sale.doneTitle', { number: sale.receipt_no ?? `#${sale.number}` })}
          </Text>
          <Text variant="display" align="center" tabular testID="sale-done-total">
            {formatMoney(sale.total_minor)}
          </Text>
          {sale.method ? (
            <Text align="center" color="textSecondary" testID="sale-done-paid">
              {t('sale.paidWith', { method: t(`sale.methods.${sale.method}` as 'sale.methods.cash') })}
            </Text>
          ) : null}
          {(sale.gift_cards ?? []).map((g) => (
            <View key={g.code} style={styles.code}>
              <Text variant="small" color="textSecondary" align="center">
                {t('giftCard.sold')}
              </Text>
              <Text variant="h2" align="center" selectable tabular testID="gift-card-code-sold">
                {g.code}
              </Text>
            </View>
          ))}
          {left.map((line) => (
            <Text key={line} variant="small" align="center" color="textSecondary" testID="sale-done-benefit">
              {line}
            </Text>
          ))}
          {sale.warnings.map((w) => (
            <StatusPill
              key={w}
              tone="warning"
              label={t('sale.lowStock', { items: w.replace(/^low_stock:\s*/, '') })}
            />
          ))}
        </View>
      ) : null}
      {sale && needsDetails ? (
        <Button
          label={t('taxInvoice.needed')}
          icon="fileText"
          variant="secondary"
          onPress={() => setInvoicing(true)}
          testID="sale-done-tax-invoice"
        />
      ) : null}
      {sale ? <TaxInvoiceSheet saleId={sale.sale_id} open={invoicing} onClose={() => setInvoicing(false)} /> : null}
      <FormError error={share.error} />
      {sale && receiptMode !== 'off' ? (
        <Button
          label={t(receiptMode === 'whatsapp' ? 'sale.sendWhatsApp' : Platform.OS === 'web' ? 'sale.printReceipt' : 'sale.shareReceipt')}
          icon={receiptMode === 'whatsapp' || Platform.OS !== 'web' ? 'share' : 'printer'}
          variant="secondary"
          loading={share.isPending}
          onPress={() => share.mutate(sale.sale_id)}
          testID="share-receipt"
        />
      ) : null}
      <Button label={t('sale.newSale')} onPress={onClose} testID="new-sale" />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ done: { alignItems: 'center', gap: spacing.sm }, code: { alignItems: 'center', gap: spacing.xs } });
