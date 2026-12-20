/** The customer page's sheet for stamps or points by hand (Release 3; moved here from PrepaidSteps in Release 3.1). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useApproval } from '@/features/approvals/useApproval';
import { useWorkspace } from '@/features/auth/session';
import { levelOf } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, FormError, useToast } from '@/ui';

import { useAdjustLoyalty, type LoyaltyKind } from '../balances';
import { WholeField } from '../fields';
import { ReasonField } from './stepParts';

/** Stamps or points by hand: a reason always; the front desk also a manager's or the owner's PIN. */
export function LoyaltyForm({
  step,
  customerId,
  onDone,
}: {
  step: { type: LoyaltyKind; sign: 1 | -1 };
  customerId: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, role } = useWorkspace();
  const approval = useApproval();
  const adjust = useAdjustLoyalty(business.id, branch.id);
  const [reason, setReason] = useState('');
  const [count, setCount] = useState<number | null>(null);
  const n = count ?? 0;
  const send = (approval_id?: string) =>
    adjust.mutateAsync(
      {
        customer_id: customerId,
        kind: step.type,
        delta: step.sign * n,
        reason: reason.trim(),
        approval_id,
      },
      {
        onSuccess: () => {
          toast(t('compliance.saved'));
          onDone();
        },
      },
    );
  return (
    <View style={styles.form}>
      <WholeField
        label={t(step.type === 'stamps' ? 'prepaid.loyalty.stamps' : 'prepaid.loyalty.points')}
        value={count}
        max={step.type === 'stamps' ? 100 : 100000}
        onChange={setCount}
        testID="prepaid-loyalty-count"
      />
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={adjust.error} />
      <Button
        label={t('common.save')}
        disabled={n <= 0 || reason.trim().length < 3}
        loading={adjust.isPending}
        onPress={async () => {
          const pin = levelOf(role, 'adjustLoyalty') === 'pin';
          const approved = pin
            ? await approval.ask({
                action: 'loyalty',
                amount: n,
                reason: reason.trim(),
                summary: t('prepaid.approvals.loyalty', { count: n }),
              })
            : null;
          if (!pin || approved) await send(approved?.id).catch(() => undefined);
        }}
        testID="prepaid-loyalty-save"
      />
      {approval.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
});
