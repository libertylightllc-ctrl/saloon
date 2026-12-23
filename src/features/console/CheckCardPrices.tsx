import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, FormError, Text } from '@/ui';

import { CHECK, lengthsOf, useCheckCardPrice, type PlanLists } from './plansApi';

/**
 * Console → Settings → Plans: open one real card checkout at each price list, to see that the card page shows exactly
 * our amount before any salon can buy (go-live, 4 Jan 2027). Nothing is recorded and no salon is involved.
 */
export function CheckCardPrices({ lists }: { lists: PlanLists }) {
  const { t } = useTranslation();
  const check = useCheckCardPrice();
  return (
    <View style={styles.block} testID="check-card-prices">
      <Text variant="bodyStrong">{t('console.plansCard.check')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.plansCard.checkHint')}
      </Text>
      <FormError error={check.error} />
      <View style={styles.actions}>
        {(['standard', 'lower'] as const).map((list) => {
          const price = lengthsOf(lists, list, CHECK.plan)?.[CHECK.months].branch_minor;
          return price ? (
            <Button
              key={list}
              label={t(`console.plansCard.check_${list}`, { amount: formatMoney(price, 'USD') })}
              variant="outline"
              size="md"
              disabled={check.isPending}
              loading={check.isPending && check.variables === list}
              onPress={() => check.mutate(list)}
              testID={`check-card-${list}`}
            />
          ) : null;
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
