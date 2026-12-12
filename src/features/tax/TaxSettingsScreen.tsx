/**
 * Settings → Tax & receipts (brief B7, owner only): registered or not, the province or state, tax numbers (a wrong
 * format saves with a warning), prices with or without tax where the law lets the salon choose, the US rate, the
 * receipt languages and number prefix, and a live sample. Rates come from the country's tax table, never typed here
 * (except the US combined rate).
 */
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession, useWorkspace } from '@/features/auth/session';
import { countryName } from '@/lib/countries';
import { LANGUAGES } from '@/lib/i18n';
import { supabase, asJson } from '@/lib/supabase';
import { spacing } from '@/theme';
import { Button, Chip, FormError, HeaderBand, ListRow, QueryState, Screen, SectionHeader, StatusPill, SwitchRow, Text, TextField, useToast } from '@/ui';

import { asksSecondTaxId, taxIdWarning, wordIn } from './documents';
import { TaxSample } from './TaxSample';
import { typedCategory, useTaxData, type TaxData } from './useTaxData';

interface Form {
  registered: boolean;
  tax_region: string | null;
  tax_id: string;
  tax_id_2: string;
  prices_include_tax: boolean;
  us_combined_rate: string;
  us_services_taxed: boolean;
  einvoice_turnover: boolean;
  receipt_language: string;
  receipt_language_2: string | null;
  invoice_prefix: string;
  trade_name: string;
}

export function TaxSettingsScreen() {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const data = useTaxData(business.country_code);
  return (
    <Screen header={<HeaderBand title={t('taxSettings.title')} onBack />}>
      <QueryState query={data}>{(d) => <TaxSettingsForm data={d} />}</QueryState>
    </Screen>
  );
}

function TaxSettingsForm({ data }: { data: TaxData }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const { reload } = useSession();
  const { business, branch } = useWorkspace();
  const lang = i18n.language.split('-')[0] ?? 'en';
  const p = data.profile;
  const [v, setV] = useState<Form>({
    registered: branch.vat_mode === 'on',
    tax_region: branch.tax_region,
    tax_id: branch.trn ?? '',
    tax_id_2: branch.tax_id_2 ?? '',
    prices_include_tax: branch.tax_inclusive,
    us_combined_rate: branch.us_combined_rate === null ? '' : String(Number(branch.us_combined_rate)),
    us_services_taxed: branch.us_services_taxed,
    einvoice_turnover: branch.einvoice_turnover,
    receipt_language: branch.receipt_language,
    receipt_language_2: branch.receipt_language_2,
    invoice_prefix: branch.invoice_prefix ?? '',
    trade_name: branch.trade_name ?? '',
  });
  const set = <K extends keyof Form>(k: K, value: Form[K]) => setV((all) => ({ ...all, [k]: value }));
  const [warnings, setWarnings] = useState<string[]>([]);
  const save = useMutation({
    mutationFn: async () => {
      const { data: out, error } = await supabase.rpc('update_branch_tax', {
        p_branch: branch.id,
        p: asJson({
          ...v,
          us_combined_rate: business.country_code === 'US' ? v.us_combined_rate.trim() : undefined,
          receipt_language_2: v.receipt_language_2 ?? '',
        }),
      });
      if (error) throw error;
      return ((out as { warnings?: string[] } | null)?.warnings ?? []) as string[];
    },
    onSuccess: (w) => {
      setWarnings(w);
      toast(t('taxSettings.saved'));
      void reload();
    },
  });

  const idLabel = wordIn(p?.tax_id_label, lang);
  const id2Label = wordIn(p?.tax_id_2_label, lang);
  const notSupported = !p || p.support_level === 'not_yet';
  const regionName = (code: string) => data.regions.find((r) => r.region_code === code)?.name ?? code;

  return (
    <View style={styles.body}>
      {notSupported ? (
        <StatusPill tone="warning" label={t('taxSettings.notSupported', { country: countryName(business.country_code, lang) })} />
      ) : null}
      {p?.support_level === 'unregistered_only' && v.registered ? <StatusPill tone="warning" label={t('taxSettings.zatca')} /> : null}
      <View style={styles.section}>
        <SectionHeader title={t('taxSettings.registration')} />
        <SwitchRow
          label={t('taxSettings.registered')}
          hint={t('taxSettings.registeredHint')}
          value={v.registered}
          onChange={(on) => set('registered', on)}
          testID="tax-registered"
        />
        {p?.needs_region ? (
          <View style={styles.section}>
            <Text variant="bodyStrong">{t('taxSettings.region')}</Text>
            <View style={styles.chips}>
              {data.regions.map((r) => (
                <Chip
                  key={r.region_code}
                  label={regionName(r.region_code)}
                  selected={v.tax_region === r.region_code}
                  onPress={() => set('tax_region', r.region_code)}
                  testID={`tax-region-${r.region_code}`}
                />
              ))}
            </View>
          </View>
        ) : null}
        {v.registered && idLabel ? (
          <TextField
            label={idLabel}
            value={v.tax_id}
            onChangeText={(x) => set('tax_id', x)}
            autoCapitalize="characters"
            maxLength={40}
            hint={taxIdWarning(v.tax_id, p?.tax_id_pattern) ? t('taxSettings.formatWarning') : undefined}
            testID="tax-id"
          />
        ) : null}
        {v.registered && id2Label && asksSecondTaxId(business.country_code, v.tax_region) ? (
          <TextField
            label={id2Label}
            value={v.tax_id_2}
            onChangeText={(x) => set('tax_id_2', x)}
            autoCapitalize="characters"
            maxLength={40}
            hint={taxIdWarning(v.tax_id_2, p?.tax_id_2_pattern) ? t('taxSettings.formatWarning') : undefined}
            testID="tax-id-2"
          />
        ) : null}
        {v.registered && p && !p.prices_include_tax_locked ? (
          <SwitchRow
            label={t('taxSettings.pricesInclude')}
            hint={t('taxSettings.pricesIncludeHint')}
            value={v.prices_include_tax}
            onChange={(on) => set('prices_include_tax', on)}
            testID="tax-prices-include"
          />
        ) : null}
        {v.registered && business.country_code === 'US' ? (
          <>
            <TextField
              label={t('taxSettings.usRate')}
              hint={t('taxSettings.usRateHint')}
              value={v.us_combined_rate}
              onChangeText={(x) => set('us_combined_rate', x.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              maxLength={6}
              testID="tax-us-rate"
            />
            <SwitchRow
              label={t('taxSettings.usServices')}
              hint={t('taxSettings.usServicesHint')}
              value={v.us_services_taxed}
              onChange={(on) => set('us_services_taxed', on)}
              testID="tax-us-services"
            />
          </>
        ) : null}
        {v.registered && p?.einvoice_turnover_minor ? (
          <SwitchRow
            label={t('taxSettings.einvoice')}
            hint={t('taxSettings.einvoiceHint')}
            value={v.einvoice_turnover}
            onChange={(on) => set('einvoice_turnover', on)}
            testID="tax-einvoice"
          />
        ) : null}
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('taxSettings.receipts')} />
        <Text variant="bodyStrong">{t('taxSettings.language')}</Text>
        <View style={styles.chips}>
          {LANGUAGES.map((l) => (
            <Chip key={l.code} label={l.nativeName} selected={v.receipt_language === l.code} onPress={() => set('receipt_language', l.code)} testID={`tax-lang-${l.code}`} />
          ))}
        </View>
        <Text variant="bodyStrong">{t('taxSettings.language2')}</Text>
        <View style={styles.chips}>
          <Chip label={t('taxSettings.none')} selected={!v.receipt_language_2} onPress={() => set('receipt_language_2', null)} testID="tax-lang2-none" />
          {LANGUAGES.filter((l) => l.code !== v.receipt_language).map((l) => (
            <Chip key={l.code} label={l.nativeName} selected={v.receipt_language_2 === l.code} onPress={() => set('receipt_language_2', l.code)} testID={`tax-lang2-${l.code}`} />
          ))}
        </View>
        <TextField
          label={t('taxSettings.prefix')}
          hint={t('taxSettings.prefixHint', { example: `${v.invoice_prefix || 'AB'}-000123` })}
          value={v.invoice_prefix}
          onChangeText={(x) => set('invoice_prefix', x.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          autoCapitalize="characters"
          maxLength={6}
          testID="tax-prefix"
        />
        <TextField label={t('taxSettings.tradeName')} hint={t('taxSettings.tradeNameHint')} value={v.trade_name} onChangeText={(x) => set('trade_name', x)} maxLength={120} testID="tax-trade-name" />
      </View>

      <TaxSample
        data={data}
        branch={{
          registered: v.registered,
          regionCode: v.tax_region,
          pricesIncludeTax: p?.prices_include_tax_locked ? p.prices_include_tax_default : v.prices_include_tax,
          usCombinedRate: v.us_combined_rate.trim() ? Number(v.us_combined_rate) : null,
          usServicesTaxed: v.us_services_taxed,
          legacy: { name: branch.tax_name, rateBps: Number(branch.tax_rate_bps), name2: branch.tax2_name, rate2Bps: Number(branch.tax2_rate_bps ?? 0) },
        }}
        currency={business.currency}
        timeZone={business.timezone}
        serviceCategory={typedCategory(branch.mode) === 'other_service' ? 'other_service' : 'hair_service'}
      />

      <ListRow title={t('taxSettings.items')} meta={[t('taxSettings.itemsHint')]} chevron onPress={() => router.push('/settings/tax-items')} testID="tax-items" />

      {warnings.map((w) => (
        <StatusPill key={w} tone="warning" label={t(`taxSettings.warnings.${w}` as 'taxSettings.warnings.tax_id_format')} />
      ))}
      <FormError error={save.error} />
      <Button label={t('common.save')} loading={save.isPending} onPress={() => save.mutate()} testID="tax-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
