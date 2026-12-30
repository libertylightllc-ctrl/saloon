import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { activeCurrency, decimalsOf, formatAmount, formatMoney, subtract, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, Chip, MoneyInput, Text } from '@/ui';

import { cashQuick } from './cashQuick';

/** Paying in cash: what the customer hands over and what to give back. A sum on the screen only; nothing of it is saved. */
export function CashReceived({ due }: { due: Minor }) {
  const { t } = useTranslation();
  const [received, setReceived] = useState<Minor | null>(null);
  const back = received === null ? 0 : subtract(received, due);
  return (
    <Card style={styles.card}>
      <MoneyInput label={t('sale.cashReceived')} value={received} onChange={setReceived} testID="cash-received" />
      <View style={styles.quick}>
        {cashQuick(due, decimalsOf(activeCurrency())).map((amount) => (
          <Chip key={amount} label={formatAmount(amount)} selected={amount === received} onPress={() => setReceived(amount)} testID={`cash-quick-${amount}`} />
        ))}
      </View>
      {received === null ? null : (
        <View style={styles.row}>
          <Text variant="h4" color={back < 0 ? 'text' : 'primaryText'} style={styles.flex}>
            {t(back < 0 ? 'sale.stillToPay' : 'sale.giveBack')}
          </Text>
          <Text variant="h4" weight="bold" color={back < 0 ? 'text' : 'primaryText'} tabular testID="cash-back">
            {formatMoney(Math.abs(back))}
          </Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
