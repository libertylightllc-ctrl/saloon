import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatRate } from '@/features/tax/numberFormat';
import { useTax } from '@/features/tax/useTax';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Text } from '@/ui';

import type { Totals } from './basket';

/** Subtotal, discount, tax (and a second tax), tip, deposit and gift card; the amount due is in the bar below. */
export function CheckoutTotals({ totals }: { totals: Totals }) {
  const { t, i18n } = useTranslation();
  const tax = useTax();
  const { colors } = useTheme();
  const row = (label: string, value: string, testID?: string) => (
    <View key={testID ?? label} style={styles.totalRow}>
      <Text color="textSecondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="bodyStrong" weight="medium" tabular testID={testID}>
        {value}
      </Text>
    </View>
  );


  const lang = i18n.language.split('-')[0] ?? 'en';
  // Tax by country: each tax as the receipt will print it ("GST 5%", "QST 9.975%"); none at all in no-tax countries.
  const byCountry = totals.mode !== null;
  // The first main tax and the first second tax keep the markers the browser tests read (checkout-vat, checkout-tax2).
  const firstOf = (ledger: 'tax1' | 'tax2') => totals.taxes.findIndex((x) => x.ledger === ledger);
  const taxRows = totals.taxes.map((x, i) =>
    row(
      `${x.label[lang] ?? x.label.en ?? x.code} ${formatRate(x.rate)}`,
      totals.taxAdded ? formatMoney(x.amount_minor) : t('sale.vatIncluded', { amount: formatMoney(x.amount_minor) }),
      i === firstOf('tax1') ? 'checkout-vat' : i === firstOf('tax2') ? 'checkout-tax2' : `checkout-tax-${x.code}`,
    ),
  );
  return (
    <View style={[styles.totals, { borderTopColor: colors.divider }]}>
      {row(t('sale.subtotal'), formatMoney(totals.subtotal))}
      {totals.discount ? row(t('sale.discount'), formatMoney(-totals.discount)) : null}
      {byCountry ? (taxRows.length ? taxRows : row(t('sale.vat'), t('sale.vatNotApplied'), 'checkout-vat')) : null}
      {byCountry ? null : row(
        tax.rule ? tax.label : t('sale.vat'),
        !tax.rule
          ? t('sale.vatNotApplied')
          : totals.taxAdded
            ? formatMoney(totals.vat - totals.tax2)
            : t('sale.vatIncluded', { amount: formatMoney(totals.vat - totals.tax2) }),
        'checkout-vat',
      )}
      {!byCountry && tax.rule && tax.second
        ? row(
            tax.second.label,
            totals.taxAdded ? formatMoney(totals.tax2) : t('sale.vatIncluded', { amount: formatMoney(totals.tax2) }),
            'checkout-tax2',
          )
        : null}
      {totals.tip ? row(t('sale.tip'), formatMoney(totals.tip)) : null}
      {totals.depositApplied ? row(t('sale.depositApplied'), formatMoney(-totals.depositApplied)) : null}
      {totals.giftCard ? row(t('giftCard.name'), formatMoney(-totals.giftCard), 'checkout-gift-card') : null}
      {totals.rounding ? row(t('sale.cashRounding'), formatMoney(totals.rounding), 'checkout-rounding') : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  totals: { gap: spacing.xs, borderTopWidth: 1, paddingTop: spacing.md },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
