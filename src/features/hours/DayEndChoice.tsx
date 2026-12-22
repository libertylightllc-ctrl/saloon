/** "Day Ends At": midnight to 6 AM in half hours. Times too early for the hours above it are left out. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { minuteText } from './time';

const STEPS = Array.from({ length: 13 }, (_, i) => i * 30);

export function DayEndChoice({ value, atLeast = 0, hint, onChange, testID }: { value: number; atLeast?: number; hint?: string; onChange: (minutes: number) => void; testID: string }) {
  const { t } = useTranslation();
  return (
    <Field label={t('hours.dayEnd.title')} hint={hint}>
      <View style={styles.wrap} accessibilityRole="radiogroup" testID={testID}>
        {STEPS.filter((m) => m >= atLeast).map((m) => (
          <Chip key={m} label={m === 0 ? t('hours.dayEnd.midnight') : minuteText(m)} selected={m === value} onPress={() => onChange(m)} testID={`${testID}-${m}`} />
        ))}
      </View>
    </Field>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });
