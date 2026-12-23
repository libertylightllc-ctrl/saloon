/**
 * Checkout with a named customer (Release 3): their packages, memberships, stamp card and points. A service can be done
 * with a package session ("Use Package (7 left)"), a membership visit, or the membership's % off; one counted service
 * can be the stamp card's reward; points come off in whole rewards. A membership that is due can be paid here.
 * Release 3.1: a membership paused for travel, or an Unlimited one whose visits a day are used up, says why before
 * saving (the server refuses it the same way).
 * 23 Dec 2026: what to use first is marked, the points say what they are worth, and Use Maximum takes them all.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import {
  useCustomerBenefits,
  type LoyaltyNow,
  type UsableMembership,
} from '@/features/prepaid/balances';
import { petLineKey } from '@/features/pets/petSale';
import { usableAtHome, useKeptToSalon } from '@/features/home/useKeptToSalon';
import { AppError } from '@/lib/errors';
import { branchToday } from '@/lib/branchDay';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Chip, FormError, StatusPill, Stepper, Text } from '@/ui';

import { lineTitle, type BasketLine } from './basket';
import { pointsRoom, type LineUse, type SaleRewards } from './benefitLines';
import { blocksFor, pointsWorthNow, uniqueBlocks, usesFor, type BenefitsNow } from './benefitUses';
import { membershipParts } from './prepaidParts';

type SetLines = (update: (lines: BasketLine[]) => BasketLine[]) => void;

/** A line the stamp card's reward can go on: a counted service, one of it, not already paid another way. */
const rewardable = (l: BasketLine, loyalty: LoyaltyNow | null | undefined) =>
  l.kind === 'service' &&
  l.qty === 1 &&
  !l.use &&
  !!l.serviceId &&
  (loyalty?.stamp_service_ids ?? []).includes(l.serviceId);

/** The checkout's reward and points, and what create_sale is sent for them. */
export function useCheckoutBenefits(
  lines: BasketLine[],
  customerId: string | null,
  /** At a home visit (Release 4): only what the owner lets be used there. */
  atHome = false,
) {
  const { business, branch } = useWorkspace();
  const benefits = useCustomerBenefits(business.id, branch.id, customerId);
  const kept = useKeptToSalon(benefits.data ?? null, atHome);
  const loyalty = customerId ? benefits.data?.loyalty : null;
  const [rewardKey, setRewardKey] = useState<string | null>(null);
  const [pointRewards, setPointRewards] = useState(0);
  const rewardIndex = lines.findIndex((l) => l.key === rewardKey && rewardable(l, loyalty));
  const reward =
    rewardIndex >= 0 && loyalty?.reward_ready
      ? {
          key: rewardKey!,
          free: loyalty.stamp_reward !== 'percent_off',
          bps: loyalty.stamp_reward_bps ?? null,
        }
      : null;
  const rp = loyalty?.points_reward_points ?? 0;
  const rm = loyalty?.points_reward_minor ?? 0;
  const maxRewards =
    loyalty?.points_on && rp > 0 && rm > 0
      ? Math.min(Math.floor(loyalty.points / rp), Math.floor(pointsRoom(lines, { reward }) / rm))
      : 0;
  const minRewards = rp > 0 ? Math.max(Math.ceil((loyalty?.points_min ?? 0) / rp), 1) : 1;
  const used =
    Math.min(pointRewards, maxRewards) >= minRewards ? Math.min(pointRewards, maxRewards) : 0;
  const rewards: SaleRewards = { reward, pointsMinor: used * rm };
  return {
    benefits: customerId ? ((benefits.data as BenefitsNow | undefined) ?? null) : null,
    kept,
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

export function CheckoutBenefits({
  state,
  lines,
  onLines,
}: {
  state: CheckoutBenefitsState;
  lines: BasketLine[];
  onLines: SetLines;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const catalog = useCatalog(business.id);
  const b = state.benefits;
  if (!b) return null;
  const loyalty = b.loyalty;
  const soon = shiftBusinessDate(branchToday(business.timezone), 7);
  const due = b.memberships.filter(
    (m) => m.due_on <= soon && !lines.some((l) => l.customerMembershipId === m.id),
  );
  const services = lines.filter((l) => l.kind === 'service' && l.serviceId);
  const usable = usableAtHome(b, state.kept);
  const usableLines = state.kept ? lines.filter((l) => l.kind !== 'package' || l.atHome !== false) : lines;
  const options = services.map((l) => ({ line: l, uses: usesFor(l, usable, usableLines, t) }));
  const stays = [...b.packages, ...b.memberships].filter((x) => state.kept?.has(x.id));
  const shown = options.filter((o) => o.line.use || o.uses.length);
  const blocks = uniqueBlocks(
    services.flatMap((l) => blocksFor(l, usable, lines, (d) => dates.day(d, 'd MMM'))),
  );
  const worth = loyalty ? pointsWorthNow(loyalty) : null;
  const pointsText =
    worth === null
      ? t('prepaid.checkout.points', { points: loyalty?.points ?? 0 })
      : t('prepaid.checkout.pointsWorthUpTo', {
          points: loyalty?.points ?? 0,
          amount: formatMoney(worth),
        });
  const rewardLines = loyalty?.reward_ready ? lines.filter((l) => rewardable(l, loyalty)) : [];
  if (!shown.length && !due.length && !loyalty && !blocks.length && !stays.length) return null;

  // A session or a visit is a line of its own (one of the service); a membership's % off goes on the whole line.
  const use = (line: BasketLine, u: LineUse) =>
    onLines((all) => {
      if (u.kind === 'membership_off')
        return all.map((l) => (l.key === line.key ? { ...l, use: u } : l));
      const own = { ...line, key: `${line.serviceId}-${u.kind}-${Date.now()}`, qty: 1, use: u };
      return line.qty === 1
        ? all.map((l) => (l.key === line.key ? own : l))
        : [...all.map((l) => (l.key === line.key ? { ...l, qty: l.qty - 1 } : l)), own];
    });
  // Back to a paid service: onto the service's own line when there is one.
  const stopUsing = (line: BasketLine) =>
    onLines((all) => {
      if (line.use?.kind === 'membership_off')
        return all.map((l) => (l.key === line.key ? { ...l, use: undefined } : l));
      const base = petLineKey(line.serviceId!, line.pet);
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
            loyalty.stamps_on
              ? t('prepaid.checkout.stampsOf', {
                  have: loyalty.stamps,
                  needed: loyalty.stamps_needed,
                })
              : null,
            loyalty.points_on ? pointsText : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
      {shown.map(({ line, uses }) => (
        <View key={line.key} style={styles.row}>
          <Text variant="bodyStrong">{lineTitle(line)}</Text>
          <View style={styles.chips}>
            {/* With more than one way, the first is the one to use first; nothing is chosen by itself. */}
            {!line.use && uses.length > 1 ? (
              <StatusPill tone="success" label={t('prepaid.checkout.useFirst')} />
            ) : null}
            {line.use ? (
              <Chip
                icon="x"
                label={line.use.from}
                selected
                onPress={() => stopUsing(line)}
                testID={`benefit-off-${line.name}`}
              />
            ) : (
              uses.map((u, i) => (
                <Chip
                  key={`${u.testID}-${i}`}
                  label={u.label}
                  onPress={() => use(line, u.use)}
                  testID={`benefit-${u.testID}-${line.name}`}
                />
              ))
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
                label={lineTitle(l)}
                selected={state.rewardKey === l.key}
                onPress={() => state.setRewardKey(state.rewardKey === l.key ? null : l.key)}
                testID={`reward-${l.name}`}
              />
            ))}
          </View>
        </View>
      ) : null}
      {loyalty?.points_on && state.maxRewards >= state.minRewards ? (
        <View style={styles.row}>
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
              onChange={(n) =>
                state.setPointRewards(
                  n > 0 && n < state.minRewards ? (n > state.pointRewards ? state.minRewards : 0) : n,
                )
              }
              testID="points-use"
            />
          </View>
          {/* The most this bill can take: never more than what is left to pay for. */}
          {state.pointRewards < state.maxRewards ? (
            <Button
              label={t('prepaid.checkout.useMaximum', {
                amount: formatMoney(state.maxRewards * loyalty.points_reward_minor),
              })}
              size="sm"
              variant="secondary"
              onPress={() => state.setPointRewards(state.maxRewards)}
              testID="points-max"
            />
          ) : null}
        </View>
      ) : null}
      {stays.length ? (
        <Text variant="small" color="textSecondary" testID="benefit-salon-only">
          {t('homeVisits.pay.salonOnly', { names: stays.map((x) => x.name).join(', ') })}
        </Text>
      ) : null}
      {blocks.map((x) => (
        <FormError
          key={`${x.membershipId}-${x.code}`}
          error={new AppError(x.code)}
          values={x.values}
          testID={`benefit-blocked-${x.code}`}
        />
      ))}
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

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  points: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
