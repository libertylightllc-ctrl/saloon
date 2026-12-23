/** Starter, Advanced and Team on the app's own welcome page (22 Dec 2026), once they are on sale: the standard prices a
 *  month, what 3 months cost, and the countries with lower ones (as scripts/site/plans.mjs). */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { priceText } from '@/config/pricing';
import type { PublicPlans } from '@/features/plan/api';
import { brandPalette as B, spacing } from '@/theme';
import { Text } from '@/ui';

import { planFigures } from './price';

const PLANS = ['starter', 'advanced', 'team'] as const;

export function PlanPrices({ plans }: { plans: PublicPlans }) {
  const { t } = useTranslation();
  const figures = planFigures(plans.standard);
  return (
    <View style={styles.list}>
      {PLANS.map((plan) => (
        <View key={plan} style={styles.row} testID={`landing-plan-${plan}`}>
          <View style={styles.head}>
            <Text variant="h4" style={styles.white}>
              {t(`plan.names.${plan}`)}
            </Text>
            <Text variant="h3" tabular style={styles.white}>
              {t('auth.landing.plans.month', { price: figures[plan] })}
            </Text>
          </View>
          <Text variant="small" style={styles.muted}>
            {plan === 'team'
              ? t('auth.landing.plans.team', { people: 10, extra: figures.extra })
              : plan === 'starter'
                ? t('auth.landing.plans.starterWho', { people: 5, extra: figures.starterExtra })
                : t('auth.landing.plans.upTo', { people: 5 })}
          </Text>
          <Text variant="small" style={styles.muted}>
            {t('auth.landing.plans.billed', { total: priceText(plans.standard[plan][3].branch_minor, 'USD') })}
          </Text>
        </View>
      ))}
      <Text variant="small" style={styles.muted}>
        {t('plan.taxLine')}
      </Text>
      {plans.countries.length ? (
        <Text variant="small" style={styles.muted} testID="landing-lower">
          {`${t('auth.landing.plans.lowerTitle', { count: plans.countries.length })}. ${t('auth.landing.plans.yourCountry')}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { alignSelf: 'stretch', gap: spacing.md },
  row: { gap: 2, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: B.navyLine },
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm },
  white: { color: B.onNavy },
  muted: { color: B.onNavyMuted },
});
