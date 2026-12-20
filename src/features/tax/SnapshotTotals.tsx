/**
 * A sale's totals as its receipt printed them (the frozen copy): each tax, cash rounding, gift card and deposit, in
 * the salon's currency. Shown on the sale's page for sales with tax by country. Release 3.1: the discount named by
 * what it was (points, a membership's % off, the stamp card's reward, the typed discount), from the sale's lines.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Text } from '@/ui';

import { formatAmountIn, formatRate } from './numberFormat';
import { discountLabel, discountParts, type DiscountLine, type Say } from './receiptBenefits';
import type { Translate } from './receiptDoc';
import type { ReceiptSnapshot } from './snapshot';

export function SnapshotTotals({
  snap,
  lines = [],
}: {
  snap: ReceiptSnapshot;
  lines?: readonly DiscountLine[];
}) {
  const { t, i18n } = useTranslation();
  const say: Say = (key, values) => (t as unknown as Translate)(key, values?.(false));
  const discounts = discountParts({
    total: snap.discount,
    subtotal: snap.subtotal,
    lines,
    benefits: snap.benefits,
  });
  const lang = i18n.language.split('-')[0] ?? 'en';
  const money = (minor: number) =>
    formatAmountIn(minor, snap.currency, snap.decimals, snap.number_format);
  const row = (label: string, value: string, strong = false, testID?: string) => (
    <View key={label} style={styles.row}>
      <Text
        variant={strong ? 'h4' : 'body'}
        color={strong ? 'text' : 'textSecondary'}
        style={styles.flex}
      >
        {label}
      </Text>
      <Text variant={strong ? 'h4' : 'bodyStrong'} tabular testID={testID}>
        {value}
      </Text>
    </View>
  );
  const taxRow = (x: ReceiptSnapshot['taxes'][number]) =>
    row(
      `${x.label[lang] ?? x.label.en ?? x.code} ${formatRate(x.rate)}`,
      snap.inclusive
        ? t('sale.vatIncluded', { amount: money(x.amount_minor) })
        : money(x.amount_minor),
      false,
      `sale-tax-${x.code}`,
    );
  return (
    <>
      {snap.receipt_no ? row(t('receipt.number'), snap.receipt_no, false, 'sale-receipt-no') : null}
      {row(t('sale.subtotal'), money(snap.subtotal))}
      {discounts.map((d) =>
        row(discountLabel(d, say), money(-d.amount), false, `sale-discount-${d.kind}`),
      )}
      {snap.taxes.map(taxRow)}
      {snap.mode === 'tax' ? null : row(t('sale.vat'), t('sale.vatNotApplied'), false, 'sale-vat')}
      {snap.tip ? row(t('sale.tip'), money(snap.tip)) : null}
      {row(t('receipt.total'), money(snap.total), true, 'sale-total')}
      {snap.deposit ? row(t('sale.depositApplied'), money(-snap.deposit)) : null}
      {snap.gift_card ? row(t('giftCard.name'), money(-snap.gift_card)) : null}
      {snap.cash_rounding ? row(t('sale.cashRounding'), money(snap.cash_rounding)) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
