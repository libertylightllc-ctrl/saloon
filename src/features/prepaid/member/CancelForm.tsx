/**
 * Cancel a membership (Release 3, with Release 3.1's minimum months, choice 5): it stops renewing and the month paid
 * runs to its end; with Refund This Month, that month's payment goes back under the sale-refund rule. Before the plan's
 * minimum months are paid, the sheet says how many are left and only the owner can cancel (always with a reason).
 */
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, FormError, SwitchRow, Text, useToast } from '@/ui';

import { useCancelMembership, type CustomerMembership, type RefundMethod } from '../balances';
import { RefundLoyaltyNote, useRefundLoyaltyWarning } from '../refundLoyalty';
import { minMonthsLeft, withLeft } from './look';
import { MethodTabs, ReasonField, useRefundRule } from './stepParts';

export function CancelForm({
  m,
  customerName,
  onDone,
}: {
  m: CustomerMembership;
  customerName: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, role } = useWorkspace();
  const cancel = useCancelMembership(business.id, branch.id);
  const rule = useRefundRule(customerName);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<RefundMethod>('cash');
  const [key] = useState(() => Crypto.randomUUID());
  const [refundMonth, setRefundMonth] = useState(false);
  const amount = m.month_refund_minor ?? 0;
  const owed = minMonthsLeft(m);
  const ownerOnly = owed > 0 && role !== 'owner';
  // No money back: owner or manager. This month's money back: whoever can refund a sale.
  const mayCancel = can(role, 'manageBalances');
  const mayRefund = can(role, 'refund') && amount > 0;
  const refunding = refundMonth || !mayCancel;
  const warning = useRefundLoyaltyWarning(
    branch.id,
    { customer_membership_id: m.id },
    refunding ? amount : null,
  );
  const reasonOk = reason.trim().length >= 3;
  const done = (message: string) => {
    toast(message);
    onDone();
  };
  const send = (approval_id?: string) =>
    cancel.mutateAsync(
      {
        customer_membership_id: m.id,
        reason: reason.trim(),
        refund: refunding,
        ...(refunding ? { method, idempotency_key: key, approval_id } : {}),
      },
      {
        onSuccess: () =>
          done(
            refunding
              ? t('sales.refunded', { amount: formatMoney(amount) })
              : t('compliance.saved'),
          ),
      },
    );
  const confirm = () =>
    void (refunding
      ? rule.run({ amount, reason: reason.trim(), warning }, send)
      : send().catch(() => undefined));

  return (
    <View style={styles.form}>
      <Text variant="bodyStrong">{t('prepaid.memberships.cancelConfirm')}</Text>
      <Text variant="small" color="textSecondary">
        {t('prepaid.memberships.cancelHint')}
      </Text>
      {owed > 0 ? (
        <Text weight="medium" testID="prepaid-min-months">
          {t('prepaid.cancel.minLeft', withLeft({ min: m.min_months ?? 0 }, owed))}
        </Text>
      ) : null}
      {ownerOnly ? null : (
        <>
          {mayRefund && mayCancel ? (
            <SwitchRow
              label={`${t('prepaid.memberships.refundThisMonth')} · ${formatMoney(amount)}`}
              value={refundMonth}
              onChange={setRefundMonth}
              testID="prepaid-refund-month"
            />
          ) : null}
          {refunding ? <MethodTabs value={method} onChange={setMethod} /> : null}
          <ReasonField value={reason} onChange={setReason} />
          <RefundLoyaltyNote warning={refunding ? warning : null} />
          <FormError error={cancel.error} />
          <Button
            label={
              refunding
                ? `${t('prepaid.memberships.refundThisMonth')} · ${formatMoney(amount)}`
                : t('prepaid.memberships.cancel')
            }
            variant="danger"
            disabled={!reasonOk || (refunding && !mayRefund)}
            loading={cancel.isPending}
            onPress={confirm}
            testID="prepaid-cancel-confirm"
          />
        </>
      )}
      {rule.approval.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
