import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Card, Icon, StatusPill, Text } from '@/ui';

import type { PlanKey } from './api';
import { LengthPicker } from './LengthPicker';
import { firstPlan, monthlyOf, type PlanLength, type PlanOffer, type PlanOffers } from './offersApi';

const POINTS: Record<PlanKey, readonly string[]> = {
  starter: ['queue', 'sale', 'products', 'commission', 'money', 'people5', 'extra'],
  advanced: ['starter', 'pay', 'stock', 'prepaid', 'licences', 'reports', 'people5'],
  team: ['advanced', 'people10', 'extra'],
  existing: ['everything', 'keep'],
};

/** What the choice does, in one line: when it starts (in the free time: after its last day), and the unused days taken
 *  off an upgrade. */
export function changeLine(offer: PlanOffer, today: string, t: TFunction, day: (d: string) => string): string {
  const later = offer.starts_on > today;
  if (offer.change === 'now' && later) {
    return t('plan.choose.nowAfterFree', {
      start: day(offer.starts_on), end: day(offer.ends_on), credit: formatMoney(offer.credit_minor, 'USD'),
    });
  }
  if (offer.change === 'now') {
    return t('plan.choose.now', { credit: formatMoney(offer.credit_minor, 'USD'), date: day(offer.ends_on) });
  }
  if (offer.change === 'new' && later) {
    return t('plan.choose.newAfterFree', { start: day(offer.starts_on), end: day(offer.ends_on) });
  }
  if (offer.change === 'new') return t('plan.choose.new', { start: day(offer.starts_on), end: day(offer.ends_on) });
  return t(offer.change === 'renew' ? 'plan.choose.renew' : 'plan.choose.next', { start: day(offer.starts_on), end: day(offer.ends_on) });
}

export interface Choice {
  plan: PlanKey;
  offer: PlanOffer;
}

/** The plan and length on screen: what the owner picked, else the plan they have (or the smallest that fits). */
export function usePlanChoice(offers: PlanOffers | null | undefined) {
  const [picked, setPicked] = useState<PlanKey | null>(null);
  const [months, setMonths] = useState<PlanLength>(3);
  const plan = offers ? (picked ?? firstPlan(offers)) : null;
  const offer = offers?.plans.find((p) => p.plan === plan)?.lengths.find((l) => l.months === months);
  return { choice: plan && offer ? { plan, offer } : null, months, setMonths, setPlan: setPicked };
}

/**
 * Choose a plan (22 Dec 2026): the length, then Starter, Advanced or Team (and today's price, for a salon that was
 * already paying), each with its price a month and what is paid now, before tax. Prices come from the server for this
 * salon's people and country.
 */
export function PlanChooser({
  offers,
  choice,
  months,
  onMonths,
  onPlan,
}: {
  offers: PlanOffers;
  choice: Choice | null;
  months: PlanLength;
  onMonths: (m: PlanLength) => void;
  onPlan: (p: PlanKey) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  // Moving to Starter with work Starter does not have: said before paying, never after.
  const loses = choice?.plan === 'starter' && offers.plan !== 'starter' ? offers.used : [];

  return (
    <View style={styles.body} testID="plan-chooser">
      <LengthPicker value={months} onChange={onMonths} />
      {offers.plans.map(({ plan, lengths }) => {
        const offer = lengths.find((l) => l.months === months);
        if (!offer) return null;
        const on = choice?.plan === plan;
        return (
          <Pressable
            key={plan}
            onPress={() => onPlan(plan)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            testID={`plan-option-${plan}`}
          >
            <Card
              variant="outlined"
              style={[styles.card, on && { borderColor: theme.colors.primary500, backgroundColor: theme.colors.primary50 }]}
            >
              <View style={styles.row}>
                {on ? (
                  <Icon name="circleCheck" size={22} color={theme.colors.primary500} />
                ) : (
                  <View style={[styles.ring, { borderColor: theme.colors.border }]} />
                )}
                <Text variant="h4" style={styles.flex}>
                  {t(`plan.names.${plan}`)}
                </Text>
                {offers.plan === plan ? <StatusPill status="valid" label={t('plan.choose.current')} /> : null}
              </View>
              <Text variant="h3" tabular testID={`plan-monthly-${plan}`}>
                {t('plan.choose.monthly', { price: formatMoney(monthlyOf(offer), 'USD') })}
              </Text>
              <Text color="textSecondary" tabular testID={`plan-billed-${plan}`}>
                {t(`plan.choose.billed.${months}`, { total: formatMoney(offer.price_minor, 'USD') })}
              </Text>
              <View style={styles.points}>
                {POINTS[plan].map((k) => (
                  <View key={k} style={styles.point}>
                    <Icon name="check" size={16} color={semantic.success.main} />
                    <Text variant="small" style={styles.flex}>
                      {t(`plan.points.${k}` as 'plan.points.queue')}
                    </Text>
                  </View>
                ))}
              </View>
              {offer.problem === 'too_many_people' ? (
                <Text variant="small" style={{ color: semantic.warning.hover }}>
                  {t('errors.too_many_people')}
                </Text>
              ) : null}
            </Card>
          </Pressable>
        );
      })}
      {choice ? (
        <Card variant="tinted" style={styles.card} testID="plan-summary">
          <View style={styles.row}>
            <Text variant="bodyStrong" style={styles.flex}>
              {t('plan.choose.toPay')}
            </Text>
            <Text variant="h3" tabular testID="plan-due">
              {formatMoney(Math.max(choice.offer.due_minor, 0), 'USD')}
            </Text>
          </View>
          <Text testID="plan-change-line">{changeLine(choice.offer, offers.today, t, day)}</Text>
          <Text variant="small" color="textSecondary" testID="plan-tax-line">
            {t('plan.taxLine')}
          </Text>
          {offers.branches.length > 1 ? (
            <Text variant="small" color="textSecondary">
              {t('plan.choose.perBranch')}
            </Text>
          ) : null}
          {loses.length > 0 ? (
            <View style={styles.points} testID="plan-loses">
              <Text variant="bodyStrong">{t('plan.choose.losesTitle')}</Text>
              <Text variant="small">{loses.map((f) => t(`plan.features.${f}`)).join(' · ')}</Text>
              <Text variant="small" color="textSecondary">
                {t('plan.choose.losesBody')}
              </Text>
            </View>
          ) : null}
          {choice.offer.problem ? (
            <Text style={{ color: semantic.error.main }} testID="plan-problem">
              {t(`errors.${choice.offer.problem}`)}
            </Text>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  points: { gap: spacing.xs },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  ring: { width: 20, height: 20, margin: 1, borderRadius: 10, borderWidth: 1.75 },
  flex: { flex: 1 },
});
