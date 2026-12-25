import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Card, FormError, Text } from '@/ui';

import { isBalance } from './balanceColumns';
import { money, own } from './parts';
import type { ImportFlowState } from './useImportFlow';

/** Before anything is saved: what the file adds up to, to compare with the old app, and the largest one in it. */
export function TotalStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const { total, kind } = flow;
  if (!total || !isBalance(kind)) return null;
  const value = money(total.value, flow.lists.currency);
  return (
    <View style={styles.body} testID="import-total">
      <Card variant="tinted" style={styles.card}>
        <Text variant="small">{t(`bring.total.count.${kind}`, { n: total.count, visits: total.visits })}</Text>
        <Text variant="display" tabular testID="import-total-value">
          {value}
        </Text>
        <Text>{t(`bring.total.what.${kind}`)}</Text>
      </Card>
      <Text variant="h4">{t('bring.total.match')}</Text>
      {total.largest ? (
        <Text testID="import-total-largest">{t('bring.total.largest', { name: own(total.largest.title || '—'), value: money(total.largest.value, flow.lists.currency) })}</Text>
      ) : null}
      <Text color="textSecondary">{t('bring.total.books')}</Text>
      <FormError error={flow.error} />
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.lg }, card: { gap: spacing.sm } });
