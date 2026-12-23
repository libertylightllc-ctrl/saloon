/**
 * The member card itself (H 29): the salon's logo and name, the customer and her number, each membership with its
 * status colour, visits left this month and next payment, each package with its sessions left, stamps, points, gift card balance and terms. Drawn inside
 * <CardLanguage>, so `t` and every <Text> are in the salon's language.
 */
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { customerNo } from '@/features/customers/number';
import { withLeft } from '@/features/prepaid/member/look';
import { logoUrl } from '@/features/settings/logo';
import { formatBusinessDate } from '@/lib/dates';
import { isCurrency } from '@/lib/currencies';
import { formatBps, formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { spacing, useTheme } from '@/theme';
import { StatusPill, Text } from '@/ui';

import { cardTitleKey, MEMBER_TONE, memberStateLabel, stampCircles, visitsValue } from './cardView';
import type { CardMembership, CardPackage, PublicCard } from './types';

export function MemberCard({ card }: { card: PublicCard }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const date = (d: string) => formatBusinessDate(d, 'd MMM yyyy', i18n.language);
  const money = (minor: number) =>
    formatMoney(minor, isCurrency(card.currency) ? card.currency : undefined);
  return (
    <View
      testID="member-card"
      style={[styles.card, { backgroundColor: theme.colors.band, borderRadius: theme.radius.lg }]}
    >
      <View style={styles.top}>
        {card.salon.logo_path ? (
          <Image
            source={{ uri: logoUrl(card.salon.logo_path) }}
            style={styles.logo}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <View style={styles.flex}>
          <Text weight="semibold" color="onBand" numberOfLines={1}>
            {card.salon.name}
          </Text>
          {card.salon.branch_name ? (
            <Text variant="small" color="onBandMuted" numberOfLines={1}>
              {card.salon.branch_name}
            </Text>
          ) : null}
        </View>
        <Text
          variant="small"
          weight="medium"
          style={{ color: theme.colors.navMark }}
          testID="member-card-title"
        >
          {t(cardTitleKey(card))}
        </Text>
      </View>

      <View>
        <Text variant="h2" color="onBand" testID="member-card-name">
          {card.customer.name}
        </Text>
        <Text color="onBandMuted" tabular testID="member-card-number">
          {customerNo(card.customer.number)}
        </Text>
      </View>

      {(card.memberships ?? []).map((m, i) => (
        <Membership key={`m${i}`} m={m} date={date} money={money} />
      ))}

      {(card.packages ?? []).map((p, i) => (
        <PackageBlock key={`p${i}`} p={p} date={date} />
      ))}

      {card.stamps ? (
        <View style={styles.block} testID="member-card-stamps">
          <View style={styles.stamps}>
            {stampCircles(card.stamps.have, card.stamps.needed).map((filled, i) => (
              <View
                key={i}
                style={[
                  styles.stamp,
                  { borderColor: theme.colors.navMark },
                  filled ? { backgroundColor: theme.colors.navMark } : null,
                ]}
              />
            ))}
          </View>
          <Text variant="small" color="onBandMuted">
            {card.stamps.reward === 'percent_off' && card.stamps.reward_bps
              ? t('prepaid.loyalty.previewPercent', {
                  count: card.stamps.needed,
                  percent: formatBps(card.stamps.reward_bps),
                })
              : t('prepaid.loyalty.previewFree', { count: card.stamps.needed })}
          </Text>
        </View>
      ) : null}

      {card.points ? (
        <View style={styles.row} testID="member-card-points">
          <Text weight="semibold" color="onBand" style={styles.flex}>
            {t('prepaid.receipt.points', { points: card.points.have })}
          </Text>
          <Text variant="small" color="onBandMuted">
            {t('prepaid.loyalty.rewardRule', {
              count: card.points.reward_points,
              points: card.points.reward_points,
              amount: money(card.points.reward_minor),
            })}
          </Text>
        </View>
      ) : null}

      {card.gift_card_minor ? (
        <Fact
          label={t('giftCards.customerBalance')}
          value={money(card.gift_card_minor)}
          testID="member-card-gift"
        />
      ) : null}

    </View>
  );
}

function Membership({
  m,
  date,
  money,
}: {
  m: CardMembership;
  date: (d: string) => string;
  money: (minor: number) => string;
}) {
  const { t } = useTranslation();
  const visits = visitsValue(m, t);
  return (
    <View style={styles.block} testID="member-card-membership">
      <View style={styles.row}>
        <Text weight="semibold" color="onBand" style={styles.flex}>
          {m.benefit === 'percent_off' && m.percent_bps
            ? `${m.name} · ${t('prepaid.common.percentOffValue', { percent: formatBps(m.percent_bps) })}`
            : m.name}
        </Text>
        <StatusPill tone={MEMBER_TONE[m.state]} label={memberStateLabel(m, t, date)} />
      </View>
      <View style={styles.facts}>
        {visits ? (
          <Fact label={t('card.visitsLeftMonth')} value={visits} testID="member-card-visits" />
        ) : null}
        {m.due_on ? (
          <Fact
            label={t('card.nextPayment')}
            value={
              m.price_minor
                ? t('card.amountDue', { amount: money(m.price_minor), date: date(m.due_on) })
                : date(m.due_on)
            }
            testID="member-card-due"
          />
        ) : null}
      </View>
      <Text variant="small" color="onBandMuted">
        {t('card.memberSince', { date: date(m.starts_on) })}
      </Text>
      <Terms text={m.terms} />
    </View>
  );
}

function PackageBlock({ p, date }: { p: CardPackage; date: (d: string) => string }) {
  const { t, i18n } = useTranslation();
  return (
    <View style={styles.block} testID="member-card-package">
      <View style={styles.row}>
        <Text weight="semibold" color="onBand" style={styles.flex}>
          {p.name}
        </Text>
        {p.shared ? <StatusPill tone="neutral" label={t('card.shared')} /> : null}
      </View>
      {p.items.map((i, n) => (
        <Text key={n} color="onBand" tabular testID="member-card-sessions">
          {labelled(
            i.name,
            t('prepaid.common.leftOf', withLeft({ total: i.sessions }, i.left)),
            i18n.language,
          )}
        </Text>
      ))}
      <Text variant="small" color="onBandMuted">
        {p.valid_until
          ? t('prepaid.common.validUntil', { date: date(p.valid_until) })
          : t('prepaid.common.noExpiry')}
      </Text>
      <Terms text={p.terms} />
    </View>
  );
}

function Terms({ text }: { text?: string }) {
  const { t } = useTranslation();
  if (!text) return null;
  return (
    <View testID="member-card-terms">
      <Text variant="small" color="onBandMuted">
        {t('card.terms')}
      </Text>
      <Text variant="small" color="onBand">
        {text}
      </Text>
    </View>
  );
}

function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={styles.fact} testID={testID}>
      <Text variant="small" color="onBandMuted">
        {label}
      </Text>
      <Text weight="semibold" color="onBand" tabular>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  logo: { width: 40, height: 40, borderRadius: 20 },
  flex: { flex: 1 },
  block: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  facts: { flexDirection: 'row', gap: spacing.lg, flexWrap: 'wrap' },
  fact: { gap: 2 },
  stamps: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stamp: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
});
