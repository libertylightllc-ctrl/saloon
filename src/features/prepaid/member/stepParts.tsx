/**
 * Parts the customer page's sheets share (PrepaidSteps, CancelForm): the reason field, the refund method, and the
 * sale-refund rule for money given back (the front desk asks for a PIN first; a manager's own sale is asked by the
 * server).
 */
import { useTranslation } from 'react-i18next';

import { isApprovalNeeded } from '@/features/approvals/api';
import { useApproval } from '@/features/approvals/useApproval';
import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { levelOf } from '@/lib/permissions';
import { SegmentTabs, TextField } from '@/ui';

import type { RefundMethod } from '../balances';

export function ReasonField({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <TextField
      label={t('sales.reason')}
      hint={t('prepaid.common.reasonHint')}
      value={value}
      onChangeText={onChange}
      maxLength={200}
      testID="prepaid-reason"
    />
  );
}

export function MethodTabs({
  value,
  onChange,
}: {
  value: RefundMethod;
  onChange: (m: RefundMethod) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentTabs<RefundMethod>
      items={(['cash', 'card', 'wallet'] as const).map((m) => ({
        key: m,
        label: t(`sale.methods.${m}`),
      }))}
      value={value}
      onChange={onChange}
      testID="prepaid-method"
    />
  );
}

/** Money back under the sale-refund rule; `sheet` is the PIN sheet to render in the form. */
export function useRefundRule(customerName: string) {
  const { t } = useTranslation();
  const { role } = useWorkspace();
  const approval = useApproval();
  const run = async (
    { amount, reason, warning }: { amount: number; reason: string; warning: string | null },
    send: (approvalId?: string) => Promise<unknown>,
  ) => {
    const summary = `${t('sales.refund')} ${formatMoney(amount)} · ${customerName}`;
    const ask = async () =>
      (await approval.ask({ action: 'refund', amount, reason, summary, warning }))?.id;
    try {
      if (levelOf(role, 'refund') !== 'pin') return void (await send());
      const id = await ask();
      if (id) await send(id);
    } catch (error) {
      if (!isApprovalNeeded(error)) return;
      const id = await ask();
      if (id) await send(id).catch(() => undefined);
    }
  };
  return { approval, run };
}
