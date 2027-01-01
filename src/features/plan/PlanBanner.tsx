import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Card, Icon, PromoBanner, Text } from '@/ui';

import { freeDaysLeft, paidDaysLeft, paidLast, usePlanStatus } from './api';
import { canOfferPlans } from './storePolicy';

/**
 * On Home, only while billing is on (full update, Phase 6): in the last 14 days of the free period or the pilot the
 * owner sees how long is left (stronger from 3 days); once it has ended, the owner is shown the way to a plan on the
 * website, and everyone else (and the owner in the phone apps, see storePolicy) is told why nothing new can be saved —
 * never a price. A paid plan does not renew by itself: its owner sees in the last 14 days when it ends, and its words never
 * speak of free time (1 Jan 2027). A disputed card payment (Part 2.4) shows the owner "Payment failed · access until <date>". While
 * billing is off nothing is shown.
 */
export function PlanBanner() {
  const { t } = useTranslation();
  const router = useRouter();
  const { business, role } = useWorkspace();
  const theme = useTheme();
  const dates = useDates();
  const plan = usePlanStatus(business.id);
  if (!plan.data) return null;
  const p = plan.data;
  if (!p.billing_enabled) return null;
  if (p.active && p.paid && p.grace_until && !p.free && p.access_type !== 'comp') {
    if (!can(role, 'requestPlan')) return null;
    return (
      <Card variant="outlined" style={styles.card} testID="plan-grace">
        <Icon name="warning" size={20} color={semantic.error.main} />
        <View style={styles.flex}>
          <Text variant="h4">{t('plan.grace.line', { date: dates.day(p.grace_until, 'd MMM') })}</Text>
          <Text variant="small" color="textSecondary">
            {t('plan.grace.body')}
          </Text>
        </View>
        {canOfferPlans ? (
          <Button label={t('plan.banner.action')} size="sm" variant="outline" onPress={() => router.push('/plan')} testID="plan-grace-open" />
        ) : null}
      </Card>
    );
  }
  const paidLeft = paidDaysLeft(p);
  if (p.active && paidLeft !== null) {
    if (paidLeft > 14 || !can(role, 'requestPlan')) return null;
    return (
      <Card variant="outlined" style={styles.card} testID="plan-ending">
        <Icon name="wallet" size={20} color={paidLeft <= 3 ? semantic.warning.main : theme.colors.primary500} />
        <View style={styles.flex}>
          <Text variant="h4">{t(paidLeft === 0 ? 'plan.ending.today' : 'plan.ending.title', { date: dates.day(p.paid_until!, 'd MMMM yyyy') })}</Text>
          <Text variant="small" color="textSecondary">
            {t('plan.ending.body')}
          </Text>
        </View>
        {canOfferPlans ? (
          <Button label={t('plan.banner.action')} size="sm" variant="outline" onPress={() => router.push('/plan')} testID="plan-ending-open" />
        ) : null}
      </Card>
    );
  }
  if (p.active) {
    if (!p.free || p.paid || p.access_type === 'comp' || !p.free_until || !can(role, 'requestPlan')) return null;
    const left = freeDaysLeft(p);
    if (left > 14) return null;
    return (
      <Card variant="outlined" style={styles.card} testID="plan-trial">
        <Icon name="sparkles" size={20} color={left <= 3 ? semantic.warning.main : theme.colors.primary500} />
        <View style={styles.flex}>
          <Text variant="h4">{left === 0 ? t('plan.free.lastDay') : t('plan.free.bannerTitle', { count: left })}</Text>
          <Text variant="small" color="textSecondary">
            {t(canOfferPlans ? 'plan.free.bannerBody' : 'plan.free.bannerBodyStore', { date: dates.day(p.free_until, 'd MMM') })}
          </Text>
        </View>
        {canOfferPlans ? (
          <Button label={t('plan.banner.action')} size="sm" variant="outline" onPress={() => router.push('/plan')} testID="plan-trial-open" />
        ) : null}
      </Card>
    );
  }
  const price = formatMoney(p.monthly_minor, p.currency);
  const planEnded = paidLast(p) && !p.paid;

  if (can(role, 'requestPlan') && canOfferPlans) {
    return (
      <View testID="plan-banner">
        <PromoBanner
          title={t(
            p.requested_at
              ? 'plan.banner.requestedTitle'
              : planEnded
                ? 'plan.ending.ended'
                : p.free_until
                  ? 'plan.banner.trialEndedTitle'
                  : 'plan.banner.title',
          )}
          body={
            planEnded && !p.requested_at
              ? t('plan.ending.endedBody')
              : p.new_plans
                ? t(p.requested_at ? 'plan.banner.requestedPlans' : 'plan.banner.bodyPlans')
                : t(p.requested_at ? 'plan.banner.requestedBody' : 'plan.banner.body', { price })
          }
          actionLabel={t('plan.banner.action')}
          illustration="promo-setup"
          onAction={() => router.push('/plan')}
        />
      </View>
    );
  }
  return (
    <Card variant="outlined" style={styles.card} testID="plan-banner">
      <Icon name="lock" size={20} color={semantic.warning.main} />
      <View style={styles.flex}>
        <Text variant="h4">{t('plan.banner.staffTitle')}</Text>
        <Text variant="small" color="textSecondary">
          {t(can(role, 'requestPlan') ? 'plan.store.inactiveBody' : 'plan.banner.staffBody')}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
});
