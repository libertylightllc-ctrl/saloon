/**
 * Parts of the Loyalty page (Release 3.1, part D): the type choice with one line under each type, and "What The
 * Customer Sees": the stamp card's circles with its reward, and the points rule in the salon's own numbers with a live
 * example ("A visit of QAR 200.00 earns 200 points = QAR 20.00 back (10%)"); "1 point" when it is one.
 * testIDs: `loyalty-kind-<type>`, `loyalty-preview`, `loyalty-preview-stamps`, `loyalty-earn-rule`,
 * `loyalty-reward-rule`, `loyalty-example`.
 */
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { activeCurrency, decimalsOf, formatBps, formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Card, Icon, Text } from '@/ui';

import type { LoyaltySettings } from '../api';
import { exampleVisit, pointsExample } from './loyaltyMaths';

export type Kind = 'stamps' | 'points' | 'both' | 'off';

const KINDS = [
  { key: 'stamps', label: 'prepaid.loyalty.stampCard', about: 'prepaid.loyalty.aboutStamps' },
  { key: 'points', label: 'prepaid.loyalty.points', about: 'prepaid.loyalty.aboutPoints' },
  { key: 'both', label: 'prepaid.loyalty.stampsAndPoints', about: 'prepaid.loyalty.aboutBoth' },
  { key: 'off', label: 'prepaid.loyalty.off', about: 'prepaid.loyalty.aboutOff' },
] as const;

/** Stamps, points, both or off, each with what it means under its name. */
export function KindChoice({ value, onChange }: { value: Kind; onChange: (kind: Kind) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.kinds} accessibilityRole="radiogroup" testID="loyalty-kind">
      {KINDS.map((k) => {
        const on = value === k.key;
        return (
          <Pressable
            key={k.key}
            role="radio"
            aria-checked={on}
            aria-label={t(k.label)}
            onPress={() => onChange(k.key)}
            style={[
              styles.kind,
              {
                borderRadius: theme.radius.md,
                borderColor: on ? theme.colors.primary500 : theme.colors.border,
                backgroundColor: on ? theme.colors.primary50 : theme.colors.surface,
              },
            ]}
            testID={`loyalty-kind-${k.key}`}
          >
            <View
              style={[
                styles.radio,
                { borderColor: on ? theme.colors.primary500 : theme.colors.border },
              ]}
            >
              {on ? (
                <View style={[styles.dot, { backgroundColor: theme.colors.primary500 }]} />
              ) : null}
            </View>
            <View style={styles.flex}>
              <Text variant="bodyStrong">{t(k.label)}</Text>
              <Text variant="small" color={on ? 'textOnTint' : 'textSecondary'}>
                {t(k.about)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The stamp card as the customer sees it: a few stamps filled, then the reward. */
function StampCircles({
  needed,
  free,
  bps,
}: {
  needed: number;
  free: boolean;
  bps: number | null;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const filled = Math.floor(needed * 0.3);
  return (
    <View style={styles.section} testID="loyalty-preview-stamps">
      <View style={styles.circles}>
        {Array.from({ length: needed }, (_, i) => (
          <View
            key={i}
            style={[
              styles.circle,
              { borderColor: theme.colors.primary500 },
              i < filled && { backgroundColor: theme.colors.primary500 },
            ]}
          >
            {i < filled ? <Icon name="check" size={14} color={theme.colors.onAccent} /> : null}
          </View>
        ))}
        <View
          style={[
            styles.circle,
            { borderColor: theme.colors.primary500, backgroundColor: theme.colors.primary50 },
          ]}
        >
          <Icon name="star" size={14} color={theme.colors.primaryText} />
        </View>
      </View>
      <Text>
        {free
          ? t('prepaid.loyalty.previewFree', { count: needed })
          : t('prepaid.loyalty.previewPercent', { count: needed, percent: formatBps(bps ?? 0) })}
      </Text>
    </View>
  );
}

/** The points rule and what a visit gives back. */
function PointsLines({ form }: { form: LoyaltySettings }) {
  const { t } = useTranslation();
  const rule = {
    earn: form.points_earn,
    earnMinor: form.points_earn_minor,
    rewardPoints: form.points_reward_points,
    rewardMinor: form.points_reward_minor,
  };
  const example =
    rule.earnMinor > 0
      ? pointsExample(rule, exampleVisit(rule.earnMinor, decimalsOf(activeCurrency())))
      : null;
  return (
    <View style={styles.section}>
      {rule.earn > 0 && rule.earnMinor > 0 ? (
        <Text testID="loyalty-earn-rule">
          {t('prepaid.loyalty.earnRule', {
            count: rule.earn,
            points: rule.earn,
            amount: formatMoney(rule.earnMinor),
          })}
        </Text>
      ) : null}
      {rule.rewardPoints > 0 && rule.rewardMinor > 0 ? (
        <Text testID="loyalty-reward-rule">
          {t('prepaid.loyalty.rewardRule', {
            count: rule.rewardPoints,
            points: rule.rewardPoints,
            amount: formatMoney(rule.rewardMinor),
          })}
        </Text>
      ) : null}
      {example ? (
        <Text variant="bodyStrong" testID="loyalty-example">
          {t('prepaid.loyalty.example', {
            count: example.points,
            amount: formatMoney(example.amount),
            points: example.points,
            value: formatMoney(example.value),
            percent: formatBps(example.bps),
          })}
        </Text>
      ) : null}
    </View>
  );
}

export function LoyaltyPreview({ form }: { form: LoyaltySettings }) {
  const { t } = useTranslation();
  if (!form.stamps_on && !form.points_on) return null;
  return (
    <Card variant="tinted" padding={spacing.lg} testID="loyalty-preview">
      <View style={styles.preview}>
        <Text variant="h4">{t('prepaid.loyalty.preview')}</Text>
        {form.stamps_on && form.stamps_needed >= 2 ? (
          <StampCircles
            needed={form.stamps_needed}
            free={form.stamp_reward === 'free_service'}
            bps={form.stamp_reward_bps}
          />
        ) : null}
        {form.points_on ? <PointsLines form={form} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  kinds: { gap: spacing.sm },
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1.5,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, gap: 2 },
  preview: { gap: spacing.md },
  section: { gap: spacing.sm },
  circles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  circle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
