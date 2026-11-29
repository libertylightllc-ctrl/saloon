import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { retentionMonths, useDataSettings, useSetRetention, type DataSettings } from './privacyApi';

/**
 * Console → Settings → Data (still-open brief of 29 Nov 2026, Part 3.3): where the data is stored, and how many months
 * a closed salon's data is kept after it closes before it is deleted for good (its owner is emailed 30 days before).
 * Saved with a reason; in Changes.
 */
export function DataCard() {
  const settings = useDataSettings();
  return <QueryState query={settings}>{(s) => <DataForm s={s} />}</QueryState>;
}

function DataForm({ s }: { s: DataSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const set = useSetRetention();
  const [months, setMonths] = useState(String(s.retention_months));
  const [reason, setReason] = useState('');
  const value = retentionMonths(months);
  const ok = value !== null && value !== s.retention_months && reason.trim().length >= 3;
  return (
    <Card variant="outlined" style={styles.card} testID="console-data-settings">
      <Text variant="h4">{t('console.dataSettings.title')}</Text>
      <Text testID="console-data-region">{t('console.dataSettings.region', { region: s.region })}</Text>
      <Text color="textSecondary">{t('console.dataSettings.body', { count: s.retention_months })}</Text>
      <Text variant="small" color="textSecondary" testID="console-data-waiting">
        {s.waiting > 0 && s.next_delete_on
          ? t('console.dataSettings.waiting', { count: s.waiting, date: dates.day(s.next_delete_on, 'd MMM yyyy') })
          : t('console.dataSettings.noneWaiting')}
      </Text>
      <TextField
        label={t('console.dataSettings.months')}
        hint={t('console.dataSettings.monthsHint')}
        value={months}
        onChangeText={setMonths}
        keyboardType="number-pad"
        maxLength={3}
        error={months.trim() && value === null ? t('console.dataSettings.monthsInvalid') : undefined}
        testID="console-retention-months"
      />
      <TextField label={t('console.dataSettings.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="console-retention-reason" />
      <FormError error={set.error} />
      <Button
        label={t('common.save')}
        size="md"
        disabled={!ok}
        loading={set.isPending}
        onPress={() =>
          value !== null &&
          set.mutate(
            { months: value, reason },
            {
              onSuccess: () => {
                setReason('');
                toast(t('console.dataSettings.saved', { count: value }));
              },
            },
          )
        }
        testID="console-retention-save"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
});
