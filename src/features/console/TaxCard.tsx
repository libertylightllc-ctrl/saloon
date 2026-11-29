import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, SwitchRow, Text, TextField, useToast } from '@/ui';

import { bpsToPercent, percentToBps, useAdminTax, useSetTax, type TaxSettings } from './taxApi';

/**
 * Console → Settings → Tax (still-open brief of 29 Nov 2026, Part 2.3), for Saloqo's own invoices to salons: card
 * payments go through Creem, the merchant of record, which handles the tax (the invoice says so); bank and other
 * recorded payments show VAT only while registered, taken out of the amount paid, at the salon's country's rate.
 */
export function TaxCard() {
  const tax = useAdminTax();
  return <QueryState query={tax}>{(s) => <TaxForm s={s} />}</QueryState>;
}

type Row = { country: string; percent: string };

function TaxForm({ s }: { s: TaxSettings }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const set = useSetTax();
  const [registered, setRegistered] = useState(s.vat_registered);
  const [rows, setRows] = useState<Row[]>(s.rates.map((r) => ({ country: r.country_code, percent: bpsToPercent(r.rate_bps) })));
  const [reason, setReason] = useState('');
  const put = (i: number, part: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...part } : r)));
  const codes = rows.map((r) => r.country.trim().toUpperCase());
  const countryOk = (i: number) => /^[A-Z]{2}$/.test(codes[i]!) && codes.indexOf(codes[i]!) === i;
  const rowOk = (r: Row, i: number) => countryOk(i) && percentToBps(r.percent) !== null;
  const allOk = rows.every(rowOk) && reason.trim().length >= 3 && (!registered || Boolean(s.trn));

  return (
    <Card variant="outlined" style={styles.card} testID="console-tax">
      <Text variant="h4">{t('console.tax.title')}</Text>
      <Text color="textSecondary">{t('console.tax.hint')}</Text>
      <SwitchRow
        label={t('console.tax.registered')}
        hint={t('console.tax.registeredHint')}
        value={registered}
        onChange={setRegistered}
        disabled={!s.trn && !registered}
        testID="console-tax-registered"
      />
      <Text variant="small" color={s.trn ? 'text' : 'textSecondary'} testID="console-tax-trn">
        {s.trn ? t('console.tax.trn', { trn: s.trn }) : t('console.tax.noTrn')}
      </Text>
      <Text variant="bodyStrong">{t('console.tax.rates')}</Text>
      {rows.map((r, i) => (
        <View key={i} style={styles.row} testID={`console-tax-rate-${i}`}>
          <View style={styles.code}>
            <TextField
              label={t('console.tax.country')}
              value={r.country}
              onChangeText={(v) => put(i, { country: v.toUpperCase() })}
              autoCapitalize="characters"
              maxLength={2}
              error={codes[i]!.length === 2 && !countryOk(i) ? t('console.tax.wrongCountry') : undefined}
              testID={`console-tax-country-${i}`}
            />
          </View>
          <View style={styles.rate}>
            <TextField
              label={t('console.tax.rate')}
              value={r.percent}
              onChangeText={(v) => put(i, { percent: v })}
              keyboardType="decimal-pad"
              error={r.percent.trim() !== '' && percentToBps(r.percent) === null ? t('errors.invalid_tax_rate') : undefined}
              testID={`console-tax-percent-${i}`}
            />
          </View>
          <View style={styles.name}>
            <Text variant="small" color="textSecondary">
              {/^[A-Z]{2}$/.test(codes[i]!) ? countryName(codes[i]!, i18n.language) : ''}
            </Text>
            <Button
              label={t('console.tax.removeRate')}
              variant="ghost"
              size="sm"
              onPress={() => setRows((all) => all.filter((_, j) => j !== i))}
              testID={`console-tax-remove-${i}`}
            />
          </View>
        </View>
      ))}
      <Button
        label={t('console.tax.addRate')}
        variant="ghost"
        size="sm"
        icon="plus"
        onPress={() => setRows((all) => [...all, { country: '', percent: '' }])}
        testID="console-tax-add"
      />
      <Text variant="small" color="textSecondary">
        {t('console.tax.otherCountries')}
      </Text>
      <TextField label={t('console.tax.reason')} value={reason} onChangeText={setReason} testID="console-tax-reason" />
      <FormError error={set.error} />
      <Button
        label={t('console.tax.save')}
        disabled={!allOk}
        loading={set.isPending}
        onPress={() =>
          set.mutate(
            { registered, rates: rows.map((r, i) => ({ country_code: codes[i]!, rate_bps: percentToBps(r.percent)! })), reason },
            {
              onSuccess: () => {
                setReason('');
                toast(t('console.tax.saved'));
              },
            },
          )
        }
        testID="console-tax-save"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, flexWrap: 'wrap' },
  code: { width: 96 },
  rate: { width: 120 },
  name: { flex: 1, minWidth: 120, gap: spacing.xs, paddingTop: spacing.lg },
});
