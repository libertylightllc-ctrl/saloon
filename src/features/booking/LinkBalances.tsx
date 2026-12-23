/**
 * The customer's private booking link (Release 3): what they have left at the salon — packages, membership, stamp card
 * and points. Only on this private link, never on the public booking page.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { BusinessDate } from '@/lib/dates';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

export interface LinkBalances {
  packages?: { name: string; valid_until: BusinessDate | null; items: { name: string; left: number }[] }[];
  memberships?: { name: string; benefit: string; state: string; due_on: BusinessDate; visits_left: number | null }[];
  stamps?: { have: number; needed: number };
  points?: { have: number };
}

export function LinkBalancesCard({ balances }: { balances: LinkBalances | null | undefined }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  if (!balances) return null;
  const say = (label: string, value: string) => labelled(label, value, i18n.language);
  const day = (d: BusinessDate) => dates.day(d, 'd MMM yyyy');
  const { packages = [], memberships = [], stamps, points } = balances;
  return (
    <Card variant="outlined" style={styles.card} testID="link-balances">
      {packages.length ? (
        <View style={styles.group}>
          <Text variant="bodyStrong">{t('prepaid.link.packages')}</Text>
          {packages.map((k, i) => (
            <View key={`${k.name}-${i}`} style={styles.item}>
              <Text weight="semibold">{k.name}</Text>
              {k.items.map((x) => (
                <Text key={x.name}>{say(x.name, t('prepaid.common.countLeft', { count: x.left }))}</Text>
              ))}
              <Text variant="small" color="textSecondary">
                {k.valid_until ? t('prepaid.common.validUntil', { date: day(k.valid_until) }) : t('prepaid.common.noExpiry')}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {memberships.map((m, i) => (
        <View key={`${m.name}-${i}`} style={styles.group}>
          <Text variant="bodyStrong">{t('prepaid.link.membership')}</Text>
          <Text weight="semibold">{m.name}</Text>
          <Text variant="small" color="textSecondary">
            {[
              m.visits_left !== null ? say(t('prepaid.common.visitsLeft'), String(m.visits_left)) : null,
              say(t('prepaid.common.nextPayment'), day(m.due_on)),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      ))}
      {stamps ? (
        <View style={styles.group}>
          <Text variant="bodyStrong">{t('prepaid.link.stampCard')}</Text>
          <Text>{t('prepaid.checkout.stampsOf', { have: stamps.have, needed: stamps.needed })}</Text>
        </View>
      ) : null}
      {points ? (
        <View style={styles.group}>
          <Text variant="bodyStrong">{t('prepaid.link.points')}</Text>
          <Text>{t('prepaid.checkout.points', { points: points.have })}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  group: { gap: spacing.xs },
  item: { gap: 2 },
});
