/**
 * A live sample on Settings → Tax & receipts (brief B7): what a 100 haircut and a 20 product come to with the settings
 * on screen, before they are saved — each tax, and the total.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { businessDate } from '@/lib/dates';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import { wordIn } from './documents';
import { computeTax } from './engine';
import { formatAmountIn, formatRate } from './numberFormat';
import type { BranchTax } from './types';
import type { TaxData } from './useTaxData';

export function TaxSample({
  data,
  branch,
  currency,
  timeZone,
  serviceCategory,
}: {
  data: TaxData;
  branch: BranchTax;
  currency: string;
  timeZone: string;
  serviceCategory: 'hair_service' | 'other_service';
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.split('-')[0] ?? 'en';
  const decimals = data.profile?.currency_decimals ?? 2;
  const unit = 10 ** decimals;
  const style = data.profile?.number_format ?? 'en';
  const money = (minor: number) => formatAmountIn(minor, currency, decimals, style);
  const r = computeTax({
    profile: data.profile,
    region: data.regions.find((x) => x.region_code === branch.regionCode) ?? null,
    rates: data.rates,
    branch,
    date: businessDate(new Date(), timeZone),
    lines: [
      { gross: 100 * unit, category: serviceCategory },
      { gross: 20 * unit, category: 'product', gstRate: 18 },
    ],
  });
  const row = (label: string, value: string, strong = false) => (
    <View key={label} style={styles.row}>
      <Text variant={strong ? 'bodyStrong' : 'small'} color={strong ? 'text' : 'textSecondary'} style={styles.flex}>
        {label}
      </Text>
      <Text variant={strong ? 'bodyStrong' : 'small'} tabular>
        {value}
      </Text>
    </View>
  );
  return (
    <Card variant="outlined" style={styles.card} testID="tax-sample">
      <Text variant="bodyStrong">{t('taxSettings.sample')}</Text>
      {row(t('taxSettings.sampleService'), money(100 * unit))}
      {row(t('taxSettings.sampleProduct'), money(20 * unit))}
      {r.taxes.length
        ? r.taxes.map((x) =>
            row(
              `${wordIn(x.label, lang) ?? x.code} ${formatRate(x.rate, style)}`,
              r.inclusive ? t('sale.vatIncluded', { amount: money(x.amount_minor) }) : money(x.amount_minor),
            ),
          )
        : row(t('sale.vat'), r.mode === 'payment_record' ? t('receipt.paymentRecord') : t('sale.vatNotApplied'))}
      {row(t('receipt.total'), money(r.totalBeforeTip), true)}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
