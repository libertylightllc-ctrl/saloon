/**
 * Console → Settings → Sales tax by country (brief B12): the salons' own tax, not Saloqo's. Each country with its
 * support level, salons and rates still to confirm; open one to see its rates with their history, change a rate from a
 * date (typed "CHANGE" and a reason) or its support level.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { SupportLevel } from '@/features/tax/types';
import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, Chip, FormError, ListRow, QueryState, StatusPill, Text, TextField, useToast } from '@/ui';

import { useChangeRate, useCountryRates, useSetSupportLevel, useTaxCountries, type CountryRates } from './salesTaxApi';

const LEVELS: SupportLevel[] = ['full', 'unregistered_only', 'not_yet'];

export function SalesTaxCard() {
  const { t, i18n } = useTranslation();
  const countries = useTaxCountries();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card variant="outlined" style={styles.card} testID="console-sales-tax">
      <Text variant="h4">{t('console.salesTax.title')}</Text>
      <Text color="textSecondary">{t('console.salesTax.hint')}</Text>
      <QueryState query={countries}>
        {(c) => (
          <View style={styles.list}>
            <Text variant="small" color="textSecondary">
              {LEVELS.map((l) => `${t(`console.salesTax.levels.${l}`)}: ${c.levels[l] ?? 0}`).join(' · ')}
            </Text>
            {c.countries.map((x) => (
              <ListRow
                key={x.country_code}
                title={`${countryName(x.country_code, i18n.language)} (${x.country_code})`}
                meta={[
                  t(`console.salesTax.levels.${x.support_level}`),
                  t('console.salesTax.salons', { count: x.salons, registered: x.salons_registered }),
                  t('console.salesTax.ratesNow', { count: x.rates_now }),
                ]}
                trailing={x.to_confirm ? <StatusPill tone="warning" label={t('console.salesTax.toConfirm', { count: x.to_confirm })} /> : undefined}
                chevron
                onPress={() => setOpen(x.country_code)}
                testID={`console-sales-tax-${x.country_code}`}
              />
            ))}
          </View>
        )}
      </QueryState>
      <CountrySheet country={open} onClose={() => setOpen(null)} />
    </Card>
  );
}

function CountrySheet({ country, onClose }: { country: string | null; onClose: () => void }) {
  const { i18n } = useTranslation();
  const rates = useCountryRates(country);
  return (
    <BottomSheet open={country !== null} onClose={onClose} title={country ? countryName(country, i18n.language) : ''} snapPoints={['92%']}>
      <QueryState query={rates}>{(r) => (country ? <CountryRatesView country={country} r={r} /> : null)}</QueryState>
    </BottomSheet>
  );
}

function CountryRatesView({ country, r }: { country: string; r: CountryRates }) {
  const { t } = useTranslation();
  const toast = useToast();
  const change = useChangeRate();
  const level = useSetSupportLevel();
  const [editing, setEditing] = useState<string | null>(null);
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [nextLevel, setNextLevel] = useState<SupportLevel | null>(null);
  const regionName = (code: string | null) => (code ? (r.regions.find((x) => x.region_code === code)?.name ?? code) : t('console.salesTax.national'));
  const reasonOk = reason.trim().length >= 3;

  return (
    <View style={styles.list}>
      <Text variant="small" color="textSecondary">
        {t('console.salesTax.checked', { date: r.profile?.last_checked ?? '—' })}
      </Text>
      <Text variant="bodyStrong">{t('console.salesTax.level')}</Text>
      <View style={styles.chips}>
        {LEVELS.map((l) => (
          <Chip
            key={l}
            label={t(`console.salesTax.levels.${l}`)}
            selected={(nextLevel ?? r.profile?.support_level ?? 'not_yet') === l}
            onPress={() => setNextLevel(l === r.profile?.support_level ? null : l)}
            testID={`console-sales-tax-level-${l}`}
          />
        ))}
      </View>
      {r.rates.map((x) => {
        const current = !x.valid_to && x.rate_source === 'fixed';
        return (
          <View key={x.id} style={styles.rate} testID={`console-rate-${x.tax_code}-${x.region_code ?? 'all'}`}>
            <View style={styles.row}>
              <Text style={styles.flex} color={x.valid_to ? 'textSecondary' : 'text'}>
                {`${regionName(x.region_code)} · ${x.tax_code} ${x.rate === null ? t(`console.salesTax.source.${x.rate_source}`) : `${x.rate}%`}`}
              </Text>
              {x.needs_confirmation ? <StatusPill tone="warning" label={t('console.salesTax.confirmTag')} /> : null}
              {current ? (
                <Button label={t('console.salesTax.change')} variant="ghost" size="sm" onPress={() => setEditing(editing === x.id ? null : x.id)} testID={`console-rate-change-${x.id}`} />
              ) : null}
            </View>
            <Text variant="small" color="textSecondary">
              {x.valid_to ? t('console.salesTax.period', { from: x.valid_from, to: x.valid_to }) : t('console.salesTax.since', { from: x.valid_from })}
            </Text>
          </View>
        );
      })}
      {editing || nextLevel ? (
        <View style={styles.list}>
          {editing ? (
            <>
              <TextField label={t('console.salesTax.newRate')} value={rate} onChangeText={(v) => setRate(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" maxLength={7} testID="console-rate-new" />
              <TextField label={t('console.salesTax.from')} hint="2027-01-01" value={from} onChangeText={setFrom} maxLength={10} testID="console-rate-from" />
              <TextField label={t('console.salesTax.typeChange')} value={confirm} onChangeText={setConfirm} autoCapitalize="characters" maxLength={6} testID="console-rate-confirm" />
            </>
          ) : null}
          <TextField label={t('console.salesTax.reason')} value={reason} onChangeText={setReason} maxLength={500} testID="console-rate-reason" />
          <FormError error={change.error ?? level.error} />
          <Button
            label={t('common.save')}
            disabled={!reasonOk || (editing !== null && (confirm !== 'CHANGE' || !rate || !/^\d{4}-\d{2}-\d{2}$/.test(from)))}
            loading={change.isPending || level.isPending}
            onPress={() => {
              const done = () => {
                toast(t('console.salesTax.saved'));
                setEditing(null);
                setNextLevel(null);
                setReason('');
                setConfirm('');
                setRate('');
              };
              if (editing) change.mutate({ rate_id: editing, rate, valid_from: from, reason: reason.trim(), confirm }, { onSuccess: done });
              else if (nextLevel) level.mutate({ country, level: nextLevel, reason }, { onSuccess: done });
            }}
            testID="console-rate-save"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  list: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rate: { gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
