import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ChoiceService } from '@/features/catalog/ServiceChoices';
import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

/** What the salon chose for the customer, in one card, with Change for the whole list. */
export function ChosenServices({ services, currency, onChange }: { services: readonly Omit<ChoiceService, 'category_id'>[]; currency: CurrencyCode; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <Card style={styles.card} testID="booking-chosen">
      <View style={styles.list}>
        {services.map((s) => (
          <View key={s.id}>
            <Text weight="semibold">{s.name}</Text>
            <Text variant="small" color="textSecondary">
              {[s.minutes ? t('booking.minutes', { count: s.minutes }) : null, s.from ? t('addOns.from', { amount: formatMoney(s.price, currency) }) : formatMoney(s.price, currency)].filter(Boolean).join(' · ')}
            </Text>
          </View>
        ))}
      </View>
      <Button label={t('booking.changeServices')} variant="secondary" size="sm" onPress={onChange} testID="booking-change-services" />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  list: { flex: 1, gap: spacing.sm },
});
