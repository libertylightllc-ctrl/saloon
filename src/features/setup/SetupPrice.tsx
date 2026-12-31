import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { priceText } from '@/config/pricing';
import { planFigures } from '@/features/landing/price';
import { usePublicPrices } from '@/features/plan/api';
import { canOfferPlans } from '@/features/plan/storePolicy';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

const PLANS = ['starter', 'advanced', 'team'] as const;

/**
 * What the plans cost in the country picked in setup, before the salon is made (owner, 1 Jan 2027). The server decides:
 * a country with the standard price always shows it; another only when the connection is from that country. Otherwise the
 * card says that the price shows before paying. Not shown while the plans are off, nor in the phone apps (storePolicy).
 */
export function SetupPrice({ country }: { country: string }) {
  const { t } = useTranslation();
  const p = usePublicPrices(country).data;
  if (!p?.newPlans || !canOfferPlans) return null;
  if (!p.plans)
    return (
      <Card variant="outlined" style={styles.card} testID="setup-price-later">
        <Text>{t('setup.price.later')}</Text>
      </Card>
    );
  const list = p.plans;
  const figures = planFigures(list);
  return (
    <Card variant="outlined" style={styles.card} testID="setup-price">
      <Text variant="h4">{t('setup.price.title')}</Text>
      {PLANS.map((plan) => (
        <View key={plan} testID={`setup-price-${plan}`}>
          <View style={styles.row}>
            <Text variant="bodyStrong">{t(`plan.names.${plan}`)}</Text>
            <Text variant="bodyStrong" tabular>
              {t('auth.landing.plans.month', { price: figures[plan] })}
            </Text>
          </View>
          <Text variant="small" color="textSecondary">
            {t('auth.landing.plans.billed', { total: priceText(list[plan][3].branch_minor, 'USD') })}
          </Text>
        </View>
      ))}
      <Text variant="small" color="textSecondary">
        {t('plan.taxLine')}
      </Text>
      <Text>{t('setup.price.now')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
});
