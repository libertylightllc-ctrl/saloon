import { Controller, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { normalizeDigits } from '@/lib/money';
import { semantic, spacing } from '@/theme';
import { Text, TextField } from '@/ui';

import type { BirthdayText } from './birthday';

/** Day and month only: nobody's age is kept. */
export function BirthdayField<T extends { birthday: BirthdayText }>({ control }: { control: Control<T> }) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control as unknown as Control<{ birthday: BirthdayText }>}
      name="birthday"
      render={({ field, fieldState }) => (
        <View style={styles.box}>
          <Text variant="bodyStrong">{t('customers.fields.birthday')}</Text>
          <View style={styles.row}>
            {(['day', 'month'] as const).map((part) => (
              <View key={part} style={styles.part}>
                <TextField
                  label={t(`customers.fields.${part}`)}
                  value={field.value[part]}
                  onChangeText={(v) => field.onChange({ ...field.value, [part]: normalizeDigits(v).replace(/\D/g, '') })}
                  onBlur={field.onBlur}
                  keyboardType="number-pad"
                  maxLength={2}
                  testID={`field-birthday-${part}`}
                />
              </View>
            ))}
          </View>
          <Text variant="small" color="textSecondary">
            {t('customers.fields.birthdayHint')}
          </Text>
          {fieldState.error ? (
            <Text variant="small" style={{ color: semantic.error.pressed }}>
              {t('validation.birthday')}
            </Text>
          ) : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-end' },
  part: { flex: 1, minWidth: 0 },
});
