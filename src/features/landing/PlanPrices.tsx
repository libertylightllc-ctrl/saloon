/** Starter, Advanced and Team on the app's own welcome page (22 Dec 2026), once they are on sale: the prices a
 *  month and what 3 months cost, in the visitor's country (as scripts/site/plans.mjs). */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { priceText } from '@/config/pricing';
import type { PublicPlanList } from '@/features/plan/api';
import { countryInText } from '@/lib/countries';
import { brandPalette as B, spacing } from '@/theme';
import { Text } from '@/ui';

import { planFigures } from './price';

const PLANS = ['starter', 'advanced', 'team'] as const;

export function PlanPrices({ plans, country }: { plans: PublicPlanList; country: string | null }) {
  const { t, i18n } = useTranslation();
  const figures = planFigures(plans);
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
            {t('auth.landing.plans.billed', { total: priceText(plans[plan][3].branch_minor, 'USD') })}
          </Text>
        </View>
      ))}
      <Text variant="small" style={styles.muted}>
        {t('plan.taxLine')}
      </Text>
      {country ? (
        <Text variant="small" style={styles.muted} testID="landing-country">
          {t('auth.landing.plans.forCountry', { country: countryInText(country, i18n.language) })}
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
