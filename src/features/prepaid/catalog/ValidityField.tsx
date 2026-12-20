/**
 * How long a package lasts (Release 3.1, part C): 1, 3, 6 or 12 months, Custom (1 to 60 months typed in) or No Expiry.
 * The value is `valid_months` as save_package takes it: null for No Expiry, 0 while Custom has no number yet.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { Field, WholeField } from '../fields';

const PRESETS = [1, 3, 6, 12] as const;
type Option = (typeof PRESETS)[number] | 'custom' | 'none';

const optionOf = (months: number | null): Option =>
  months === null
    ? 'none'
    : (PRESETS as readonly number[]).includes(months)
      ? (months as Option)
      : 'custom';

export function ValidityField({
  value,
  onChange,
  onWrong,
  testID,
}: {
  value: number | null;
  onChange: (months: number | null) => void;
  onWrong?: (isWrong: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  // Custom stays chosen while its number is typed, even when that number is one of the buttons' (3, 6 …).
  const [custom, setCustom] = useState(optionOf(value) === 'custom');
  const chosen: Option = custom ? 'custom' : optionOf(value);
  const pick = (o: Option) => {
    setCustom(o === 'custom');
    if (o === 'none') onChange(null);
    else if (o !== 'custom') onChange(o);
    else if (value === null) onChange(0);
  };
  return (
    <Field label={t('prepaid.form.validity')}>
      <View style={styles.chips} accessibilityRole="radiogroup" testID={testID}>
        {PRESETS.map((m) => (
          <Chip
            key={m}
            label={t('prepaid.form.monthsOption', { count: m })}
            selected={chosen === m}
            onPress={() => pick(m)}
            testID={`${testID}-${m}`}
          />
        ))}
        <Chip
          label={t('prepaid.form.custom')}
          selected={chosen === 'custom'}
          onPress={() => pick('custom')}
          testID={`${testID}-custom`}
        />
        <Chip
          label={t('prepaid.common.noExpiry')}
          selected={chosen === 'none'}
          onPress={() => pick('none')}
          testID={`${testID}-none`}
        />
      </View>
      {chosen === 'custom' ? (
        <WholeField
          label={t('prepaid.form.customMonths')}
          value={value || null}
          min={1}
          max={60}
          onChange={(v) => onChange(v ?? 0)}
          onWrong={onWrong}
          testID={`${testID}-months`}
        />
      ) : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
