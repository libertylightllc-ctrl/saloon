/** The deposit a customer leaves for a booking, and how it was paid: every form where the team books. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { MoneyInput, SegmentTabs, Text } from '@/ui';

export type DepositMethod = 'cash' | 'card' | 'wallet';

export function DepositFields({ value, onChange, method, onMethod, hint }: {
  value: Minor | null;
  onChange: (value: Minor | null) => void;
  method: DepositMethod;
  onMethod: (method: DepositMethod) => void;
  hint?: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <Text variant="bodyStrong">{t('queue.deposit')}</Text>
      <MoneyInput label={t('queue.depositAmount')} value={value} onChange={onChange} hint={hint} testID="deposit" />
      {value ? (
        <SegmentTabs<DepositMethod>
          items={(['cash', 'card', 'wallet'] as const).map((key) => ({ key, label: t(`sale.methods.${key}`) }))}
          value={method}
          onChange={onMethod}
          testID="deposit-method"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
