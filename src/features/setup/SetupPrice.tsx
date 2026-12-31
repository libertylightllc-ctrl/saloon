import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { priceText } from '@/config/pricing';
import { planFigures } from '@/features/landing/price';
import { plansFor, usePublicPrices } from '@/features/plan/api';
import { canOfferPlans } from '@/features/plan/storePolicy';
import { countryInText, OTHER_COUNTRY } from '@/lib/countries';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

const PLANS = ['starter', 'advanced', 'team'] as const;

/**
 * What the plans cost in the country picked in setup, before the salon is made (owner, 31 Dec 2026): a month's price and
 * what 3 months cost, only for that country, and that nothing is paid now. Where a mobile number from that country is
 * needed to pay, it says so here already. Not shown while the plans are off, nor in the phone apps (storePolicy).
 */
export function SetupPrice({ country }: { country: string }) {
  const { t, i18n } = useTranslation();
  const p = usePublicPrices().data;
  if (!p?.plans || !canOfferPlans) return null;
  const list = plansFor(p.plans, country);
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
        {[country === OTHER_COUNTRY ? '' : t('auth.landing.plans.forCountry', { country: countryInText(country, i18n.language) }), t('plan.taxLine')].filter(Boolean).join(' ')}
      </Text>
      <Text>{t('setup.price.now')}</Text>
      {list === p.plans.lower ? <Text testID="setup-price-phone">{t('setup.price.phone')}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm },
});
