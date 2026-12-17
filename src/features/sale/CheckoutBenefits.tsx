/**
 * Checkout with a named customer (Release 3): their packages, memberships, stamp card and points. A service can be done
 * with a package session ("Use Package (7 left)"), a membership visit, or the membership's % off; one counted service
 * can be the stamp card's reward; points come off in whole rewards. A membership that is due can be paid here.
 */
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { useCustomerBenefits, type CustomerBenefits, type LoyaltyNow, type UsableMembership } from '@/features/prepaid/balances';
import { businessDate, shiftBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, Chip, Stepper, Text } from '@/ui';

import type { BasketLine } from './basket';
import { pointsRoom, type LineUse, type SaleRewards } from './benefitLines';
import { membershipParts } from './prepaidParts';

type SetLines = (update: (lines: BasketLine[]) => BasketLine[]) => void;

/** A line the stamp card's reward can go on: a counted service, one of it, not already paid another way. */
const rewardable = (l: BasketLine, loyalty: LoyaltyNow | null | undefined) =>
  l.kind === 'service' && l.qty === 1 && !l.use && !!l.serviceId && (loyalty?.stamp_service_ids ?? []).includes(l.serviceId);

/** The checkout's reward and points, and what create_sale is sent for them. */
export function useCheckoutBenefits(lines: BasketLine[], customerId: string | null) {
  const { business, branch } = useWorkspace();
  const benefits = useCustomerBenefits(business.id, branch.id, customerId);
  const loyalty = customerId ? benefits.data?.loyalty : null;
  const [rewardKey, setRewardKey] = useState<string | null>(null);
  const [pointRewards, setPointRewards] = useState(0);
  const rewardIndex = lines.findIndex((l) => l.key === rewardKey && rewardable(l, loyalty));
  const reward =
    rewardIndex >= 0 && loyalty?.reward_ready
      ? { key: rewardKey!, free: loyalty.stamp_reward !== 'percent_off', bps: loyalty.stamp_reward_bps ?? null }
      : null;
  const rp = loyalty?.points_reward_points ?? 0;
  const rm = loyalty?.points_reward_minor ?? 0;
  const maxRewards = loyalty?.points_on && rp > 0 && rm > 0 ? Math.min(Math.floor(loyalty.points / rp), Math.floor(pointsRoom(lines, { reward }) / rm)) : 0;
  const minRewards = rp > 0 ? Math.max(Math.ceil((loyalty?.points_min ?? 0) / rp), 1) : 1;
  const used = Math.min(pointRewards, maxRewards) >= minRewards ? Math.min(pointRewards, maxRewards) : 0;
  const rewards: SaleRewards = { reward, pointsMinor: used * rm };
  return {
    benefits: customerId ? (benefits.data ?? null) : null,
    rewards,
    rewardKey: reward ? rewardKey : null,
    setRewardKey,
    pointRewards: used,
    maxRewards,
    minRewards,
    setPointRewards,
    payload: {
      ...(reward ? { stamp_reward: { line: rewardIndex + 1 } } : {}),
      ...(used > 0 ? { points_use: used * rp } : {}),
    },
    reset: () => {
      setRewardKey(null);
      setPointRewards(0);
    },
  };
}

export type CheckoutBenefitsState = ReturnType<typeof useCheckoutBenefits>;

export function CheckoutBenefits({ state, lines, onLines }: { state: CheckoutBenefitsState; lines: BasketLine[]; onLines: SetLines }) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const catalog = useCatalog(business.id);
  const b = state.benefits;
  if (!b) return null;
  const loyalty = b.loyalty;
  const soon = shiftBusinessDate(businessDate(new Date(), business.timezone), 7);
  const due = b.memberships.filter((m) => m.due_on <= soon && !lines.some((l) => l.customerMembershipId === m.id));
  const options = lines.filter((l) => l.kind === 'service' && l.serviceId).map((l) => ({ line: l, uses: usesFor(l, b, lines, t) }));
  const shown = options.filter((o) => o.line.use || o.uses.length);
  const rewardLines = loyalty?.reward_ready ? lines.filter((l) => rewardable(l, loyalty)) : [];
  if (!shown.length && !due.length && !loyalty) return null;

  // A session or a visit is a line of its own (one of the service); a membership's % off goes on the whole line.
  const use = (line: BasketLine, u: LineUse) =>
    onLines((all) => {
      if (u.kind === 'membership_off') return all.map((l) => (l.key === line.key ? { ...l, use: u } : l));
      const own = { ...line, key: `${line.serviceId}-${u.kind}-${Date.now()}`, qty: 1, use: u };
      return line.qty === 1
        ? all.map((l) => (l.key === line.key ? own : l))
        : [...all.map((l) => (l.key === line.key ? { ...l, qty: l.qty - 1 } : l)), own];
    });
  // Back to a paid service: onto the service's own line when there is one.
  const stopUsing = (line: BasketLine) =>
    onLines((all) => {
      if (line.use?.kind === 'membership_off') return all.map((l) => (l.key === line.key ? { ...l, use: undefined } : l));
      const base = line.serviceId!;
      const rest = all.filter((l) => l.key !== line.key);
      return rest.some((l) => l.key === base)
        ? rest.map((l) => (l.key === base ? { ...l, qty: l.qty + 1 } : l))
        : [...rest, { ...line, key: base, use: undefined }];
    });
  const pay = (m: UsableMembership) =>
    onLines((all) => [
      ...all,
      {
        key: `membership-${m.id}`,
        kind: 'membership',
        customerMembershipId: m.id,
        name: m.name,
        unitPriceMinor: m.monthly_price_minor,
        qty: 1,
        parts: membershipParts(m, catalog.data?.services ?? []),
      },
    ]);

  return (
    <Card variant="outlined" style={styles.card} testID="checkout-benefits">
      {loyalty ? (
        <Text variant="small" color="textSecondary" testID="checkout-loyalty">
          {[
            loyalty.stamps_on ? t('prepaid.checkout.stampsOf', { have: loyalty.stamps, needed: loyalty.stamps_needed }) : null,
            loyalty.points_on ? t('prepaid.checkout.points', { points: loyalty.points }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
      {shown.map(({ line, uses }) => (
        <View key={line.key} style={styles.row}>
          <Text variant="bodyStrong">{line.name}</Text>
          <View style={styles.chips}>
            {line.use ? (
              <Chip icon="x" label={line.use.from} selected onPress={() => stopUsing(line)} testID={`benefit-off-${line.name}`} />
            ) : (
              uses.map((u) => <Chip key={u.label} label={u.label} onPress={() => use(line, u.use)} testID={`benefit-${u.testID}-${line.name}`} />)
            )}
          </View>
        </View>
      ))}
      {rewardLines.length ? (
        <View style={styles.row}>
          <Text variant="bodyStrong">{t('prepaid.checkout.useReward')}</Text>
          <View style={styles.chips}>
            {rewardLines.map((l) => (
              <Chip
                key={l.key}
                label={l.name}
                selected={state.rewardKey === l.key}
                onPress={() => state.setRewardKey(state.rewardKey === l.key ? null : l.key)}
                testID={`reward-${l.name}`}
              />
            ))}
          </View>
        </View>
      ) : null}
      {loyalty?.points_on && state.maxRewards >= state.minRewards ? (
        <View style={styles.points}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{t('prepaid.checkout.usePoints')}</Text>
            {state.pointRewards > 0 ? (
              <Text variant="small" color="textSecondary">
                {t('prepaid.checkout.pointsOff', {
                  points: state.pointRewards * loyalty.points_reward_points,
                  amount: formatMoney(state.pointRewards * loyalty.points_reward_minor),
                })}
              </Text>
            ) : null}
          </View>
          <Stepper
            value={state.pointRewards}
            min={0}
            max={state.maxRewards}
            itemLabel={t('prepaid.checkout.usePoints')}
            onChange={(n) => state.setPointRewards(n > 0 && n < state.minRewards ? (n > state.pointRewards ? state.minRewards : 0) : n)}
            testID="points-use"
          />
        </View>
      ) : null}
      {due.map((m) => (
        <Chip
          key={m.id}
          icon="repeat"
          label={`${t('prepaid.checkout.payMembership')}: ${m.name} · ${formatMoney(m.monthly_price_minor)}`}
          onPress={() => pay(m)}
          testID={`pay-membership-${m.name}`}
        />
      ))}
    </Card>
  );
}

/** What this service line could be paid with: package sessions left, membership visits, a membership's % off. */
function usesFor(line: BasketLine, b: CustomerBenefits, lines: BasketLine[], tr: TFunction) {
  const out: { label: string; testID: string; use: LineUse }[] = [];
  if (line.use) return out;
  const usedOf = (match: (u: LineUse) => boolean) => lines.filter((l) => l.use && match(l.use)).length;
  for (const p of b.packages) {
    for (const item of p.items) {
      if (item.service_id !== line.serviceId) continue;
      const left = item.left - usedOf((u) => u.kind === 'package' && u.customerPackageItemId === item.id);
      if (left > 0) {
        out.push({
          label: tr('prepaid.checkout.usePackageLeft', { count: left }),
          testID: 'package',
          use: {
            kind: 'package',
            customerPackageItemId: item.id,
            from: p.shared ? tr('prepaid.receipt.fromPackageOf', { name: p.holder_name }) : tr('prepaid.packages.fromPackage'),
          },
        });
      }
    }
  }
  for (const sold of lines.filter((l) => l.kind === 'package')) {
    const part = sold.parts?.find((x) => x.serviceId === line.serviceId);
    const left = (part?.sessions ?? 0) - usedOf((u) => u.kind === 'package_new' && u.packageLineKey === sold.key);
    if (part && left > 0) {
      out.push({
        label: tr('prepaid.checkout.usePackageLeft', { count: left }),
        testID: 'new-package',
        use: { kind: 'package_new', packageLineKey: sold.key, from: tr('prepaid.packages.fromPackage') },
      });
    }
  }
  for (const m of b.memberships) {
    if (!m.usable) continue;
    const covered = m.all_services || m.service_ids.includes(line.serviceId!);
    if (!covered) continue;
    if (m.benefit === 'percent_off') {
      out.push({
        label: tr('prepaid.checkout.useMembership'),
        testID: 'membership-off',
        use: { kind: 'membership_off', customerMembershipId: m.id, bps: m.percent_bps ?? 0, from: tr('prepaid.receipt.membershipDiscount') },
      });
      continue;
    }
    const left = m.visits_left === null ? null : m.visits_left - usedOf((u) => u.kind === 'membership' && u.customerMembershipId === m.id);
    if (left === null || left > 0) {
      out.push({
        label: left === null ? tr('prepaid.checkout.useMembership') : tr('prepaid.checkout.useMembershipLeft', { count: left }),
        testID: 'membership',
        use: { kind: 'membership', customerMembershipId: m.id, from: tr('prepaid.checkout.fromMembership') },
      });
    }
  }
  return out;
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  points: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
