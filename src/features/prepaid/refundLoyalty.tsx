/**
 * Before a refund is approved (the owner, 17 Dec 2026): what it would take back that the customer has already used, so
 * the person approving sees it ("Points from this sale were already used, worth AED 6.00"). The database works it out
 * (refund_loyalty_preview), by the same rule the refund itself uses. Release 3.1: a sale that used points can give
 * them back with the refund ("Give Back Points Used"); the preview says how many, and what the warning becomes then.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney } from '@/lib/money';
import { asJson, supabase } from '@/lib/supabase';
import { radius, semantic, spacing } from '@/theme';
import { Icon, Text } from '@/ui';

import { pointsTakenBack, type RefundLoyalty } from './refundLoyaltyRules';

/** The sale, the package (its unused sessions) or the membership (this month's payment) being refunded. */
export type RefundTarget =
  { sale_id: string } | { customer_package_id: string } | { customer_membership_id: string };

export { canGiveBack, pointsTakenBack, type RefundLoyalty } from './refundLoyaltyRules';

/** `amount`: the money refunded, without the tip. Waits until the amount stops changing. */
export function useRefundLoyalty(branchId: string, target: RefundTarget, amount: number | null) {
  const [settled, setSettled] = useState(amount);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(amount), 400);
    return () => clearTimeout(timer);
  }, [amount]);
  return useQuery({
    queryKey: ['refund-loyalty', branchId, target, settled],
    enabled: (settled ?? 0) > 0,
    queryFn: async (): Promise<RefundLoyalty> => {
      const { data, error } = await supabase.rpc('refund_loyalty_preview', {
        p: asJson({ branch_id: branchId, ...target, amount_minor: settled }),
      });
      if (error) throw error;
      const r = data as unknown as Partial<RefundLoyalty>;
      const n = (v: unknown) => Number(v ?? 0);
      return {
        stamps_used: n(r.stamps_used),
        points_used: n(r.points_used),
        points_used_minor: n(r.points_used_minor),
        sale_points_used: n(r.sale_points_used),
        give_back: n(r.give_back),
        given_back_done: r.given_back_done === true,
        points_used_with_give_back: n(r.points_used_with_give_back ?? r.points_used),
      };
    },
  });
}

/** The words, or null when nothing was used (or the check is still running). `giveBack`: with the points given back. */
export function useRefundLoyaltyWarning(
  branchId: string,
  target: RefundTarget,
  amount: number | null,
  giveBack = false,
): string | null {
  const { t } = useTranslation();
  const used = useRefundLoyalty(branchId, target, amount).data;
  if (!used) return null;
  const points = pointsTakenBack(used, giveBack);
  if (points.points <= 0 && used.stamps_used <= 0) return null;
  return [
    points.points > 0
      ? t('prepaid.refund.pointsUsed', { amount: formatMoney(points.minor) })
      : null,
    used.stamps_used > 0 ? t('prepaid.refund.stampsUsed', { count: used.stamps_used }) : null,
  ]
    .filter(Boolean)
    .join(' ');
}

export function RefundLoyaltyNote({
  warning,
  testID = 'refund-loyalty-warning',
}: {
  warning: string | null;
  testID?: string;
}) {
  if (!warning) return null;
  return (
    <View style={styles.note} testID={testID}>
      <Icon name="warning" size={18} color={semantic.warning.main} />
      <Text variant="small" style={[styles.flex, { color: semantic.warning.hover }]}>
        {warning}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: semantic.warning.border,
    backgroundColor: semantic.warning.surface,
  },
  flex: { flex: 1 },
});
