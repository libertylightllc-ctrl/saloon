/**
 * Setup → Tax (brief B7, B11): with tax by country the rates come from the country's tax table, so a new salon only
 * picks its province or state (where the tax depends on it), types its tax number(s) and sees what its receipts will
 * be. Countries not supported yet get one line saying receipts print as payment records.
 */
import { useController, type Control, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { semantic, spacing } from '@/theme';
import { Chip, Text, TextField } from '@/ui';

import { taxIdWarning, wordIn } from './documents';
import type { TaxData } from './useTaxData';

export interface SetupTaxValues {
  tax_region: string;
  trn: string;
  tax_id_2: string;
}

export function SetupTaxFields<T extends FieldValues & SetupTaxValues>({ control, data }: { control: Control<T>; data: TaxData }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.split('-')[0] ?? 'en';
  const c = control as unknown as Control<SetupTaxValues>;
  const { field: region, fieldState } = useController({ control: c, name: 'tax_region' });
  const { field: taxId } = useController({ control: c, name: 'trn' });
  const { field: taxId2 } = useController({ control: c, name: 'tax_id_2' });
  const p = data.profile;
  if (!p || p.support_level === 'not_yet') {
    return (
      <Text variant="small" color="textSecondary" testID="setup-tax-not-supported">
        {t('setup.tax.notSupported')}
      </Text>
    );
  }
  const idLabel = wordIn(p.tax_id_label, lang);
  const id2Label = wordIn(p.tax_id_2_label, lang);
  const ca = p.country_code === 'CA';
  return (
    <View style={styles.box}>
      {p.needs_region ? (
        <View style={styles.box}>
          <Text variant="bodyStrong">{t(ca ? 'tax.province.title' : 'taxSettings.region')}</Text>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {data.regions.map((r) => (
              <Chip
                key={r.region_code}
                label={ca ? t(`tax.province.names.${r.region_code}` as 'tax.province.names.ON') : r.name}
                selected={region.value === r.region_code}
                onPress={() => region.onChange(r.region_code)}
                testID={`tax-province-${r.region_code}`}
              />
            ))}
          </View>
          {fieldState.error?.message && !region.value ? (
            <Text variant="small" style={{ color: semantic.error.hover }} accessibilityLiveRegion="polite" testID="tax-province-error">
              {t(fieldState.error.message as 'validation.province')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {idLabel ? (
        <TextField
          label={idLabel}
          value={taxId.value}
          onChangeText={taxId.onChange}
          autoCapitalize="characters"
          maxLength={40}
          hint={taxIdWarning(taxId.value, p.tax_id_pattern) ? t('taxSettings.formatWarning') : t('setup.tax.idLater')}
          testID="setup-trn"
        />
      ) : null}
      {id2Label ? (
        <TextField
          label={id2Label}
          value={taxId2.value}
          onChangeText={taxId2.onChange}
          autoCapitalize="characters"
          maxLength={40}
          hint={taxIdWarning(taxId2.value, p.tax_id_2_pattern) ? t('taxSettings.formatWarning') : undefined}
          testID="setup-tax-id-2"
        />
      ) : null}
      {p.support_level === 'unregistered_only' ? (
        <Text variant="small" color="textSecondary">
          {t('taxSettings.warnings.zatca')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
