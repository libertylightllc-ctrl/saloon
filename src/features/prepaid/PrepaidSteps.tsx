/**
 * The customer page's steps on packages, memberships and loyalty (Release 3), each in a sheet: refund unused sessions
 * and Refund This Month follow the sale-refund rule (the front desk with a PIN; a manager's own sale with a second
 * person's PIN) and say first what they take back that was already used; stamps or points by hand, and who can use a
 * shared package, need a reason, and the front desk a PIN. The database decides and logs.
 */
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isApprovalNeeded } from '@/features/approvals/api';
import { useApproval } from '@/features/approvals/useApproval';
import { useWorkspace } from '@/features/auth/session';
import { CustomerPicker } from '@/features/customers/CustomerPicker';
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, DateField, FormError, SegmentTabs, SwitchRow, Text, TextField, useToast } from '@/ui';

import {
  unusedValue,
  useAdjustLoyalty,
  useCancelMembership,
  useExtendPackage,
  useRefundPackage,
  useSetPackageUsers,
  type CustomerMembership,
  type CustomerPackage,
  type LoyaltyKind,
  type RefundMethod,
} from './balances';
import { WholeField } from './fields';
import { RefundLoyaltyNote, useRefundLoyaltyWarning } from './refundLoyalty';

export type PrepaidStep =
  | { kind: 'refund'; pkg: CustomerPackage }
  | { kind: 'extend'; pkg: CustomerPackage }
  | { kind: 'share'; pkg: CustomerPackage }
  | { kind: 'cancel'; membership: CustomerMembership }
  | { kind: 'loyalty'; type: LoyaltyKind; sign: 1 | -1 };

export function PrepaidSteps({ step, customerId, customerName, onClose }: { step: PrepaidStep | null; customerId: string; customerName: string; onClose: () => void }) {
  const { t } = useTranslation();
  const title =
    step?.kind === 'refund'
      ? t('prepaid.packages.refundUnused')
      : step?.kind === 'extend'
        ? t('prepaid.packages.newEndDate')
        : step?.kind === 'share'
          ? t('prepaid.packages.whoCanUse')
          : step?.kind === 'cancel'
            ? t('prepaid.memberships.cancel')
            : step?.kind === 'loyalty'
              ? t(`prepaid.loyalty.${step.sign > 0 ? 'add' : 'takeAway'}${step.type === 'stamps' ? 'Stamps' : 'Points'}`)
              : '';
  return (
    <BottomSheet open={step !== null} onClose={onClose} title={title}>
      {step ? <StepForm step={step} customerId={customerId} customerName={customerName} onDone={onClose} /> : null}
    </BottomSheet>
  );
}

/** Mounted each time a sheet opens, so the reason and the idempotency key start fresh. */
function StepForm({ step, customerId, customerName, onDone }: { step: PrepaidStep; customerId: string; customerName: string; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, role } = useWorkspace();
  const approval = useApproval();
  const refund = useRefundPackage(business.id, branch.id);
  const extend = useExtendPackage(business.id, branch.id);
  const share = useSetPackageUsers(business.id, branch.id);
  const cancel = useCancelMembership(business.id, branch.id);
  const adjust = useAdjustLoyalty(business.id, branch.id);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<RefundMethod>('cash');
  const [key] = useState(() => Crypto.randomUUID());
  const [refundMonth, setRefundMonth] = useState(false);
  const [date, setDate] = useState<BusinessDate | ''>(step.kind === 'extend' ? (step.pkg.valid_until ?? '') : '');
  const [users, setUsers] = useState(step.kind === 'share' ? step.pkg.users : []);
  const [count, setCount] = useState<number | null>(null);
  const reasonOk = reason.trim().length >= 3;
  // What a refund here would take back that was already used: the unused sessions, or this month's payment.
  const warning = useRefundLoyaltyWarning(
    branch.id,
    step.kind === 'cancel' ? { customer_membership_id: step.membership.id } : { customer_package_id: step.kind === 'refund' ? step.pkg.id : '' },
    step.kind === 'refund' ? unusedValue(step.pkg.items) : step.kind === 'cancel' && (refundMonth || !can(role, 'manageBalances')) ? (step.membership.month_refund_minor ?? 0) : null,
  );
  const done = (message: string) => {
    toast(message);
    onDone();
  };
  const saved = () => done(t('compliance.saved'));

  /** Money back: the front desk asks for a PIN first; a manager on their own sale is asked by the server. */
  const withRefundRule = async (amount: number, send: (approvalId?: string) => Promise<unknown>) => {
    const summary = `${t('sales.refund')} ${formatMoney(amount)} · ${customerName}`;
    const ask = async () => (await approval.ask({ action: 'refund', amount, reason: reason.trim(), summary, warning }))?.id;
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

  const reasonField = (
    <TextField label={t('sales.reason')} hint={t('prepaid.common.reasonHint')} value={reason} onChangeText={setReason} maxLength={200} testID="prepaid-reason" />
  );
  const methodField = (
    <SegmentTabs<RefundMethod>
      items={(['cash', 'card', 'wallet'] as const).map((m) => ({ key: m, label: t(`sale.methods.${m}`) }))}
      value={method}
      onChange={setMethod}
      testID="prepaid-method"
    />
  );

  if (step.kind === 'refund') {
    const left = step.pkg.items.reduce((n, i) => n + i.left, 0);
    const amount = unusedValue(step.pkg.items);
    const send = (approval_id?: string) =>
      refund.mutateAsync(
        { customer_package_id: step.pkg.id, method, reason: reason.trim(), idempotency_key: key, approval_id },
        { onSuccess: (r) => done(t('sales.refunded', { amount: formatMoney(r.amount_minor) })) },
      );
    return (
      <View style={styles.form}>
        <Text variant="bodyStrong">{t('prepaid.packages.refundConfirm', { count: left, amount: formatMoney(amount) })}</Text>
        {methodField}
        {reasonField}
        <RefundLoyaltyNote warning={warning} />
        <FormError error={refund.error} />
        <Button label={t('sales.refund')} variant="danger" disabled={!reasonOk} loading={refund.isPending} onPress={() => void withRefundRule(amount, send)} testID="prepaid-refund-confirm" />
        {approval.sheet}
      </View>
    );
  }

  if (step.kind === 'extend') {
    return (
      <View style={styles.form}>
        <Text variant="bodyStrong">{step.pkg.name}</Text>
        <DateField label={t('prepaid.packages.newEndDate')} value={date} min={step.pkg.valid_until ? shiftBusinessDate(step.pkg.valid_until, 1) : undefined} onChange={setDate} testID="prepaid-end-date" />
        <FormError error={extend.error} />
        <Button
          label={t('common.save')}
          disabled={!date || date === step.pkg.valid_until}
          loading={extend.isPending}
          onPress={() => extend.mutate({ customer_package_id: step.pkg.id, valid_until: date as BusinessDate }, { onSuccess: saved })}
          testID="prepaid-extend-save"
        />
      </View>
    );
  }

  if (step.kind === 'share') {
    return (
      <View style={styles.form}>
        <Text variant="small" color="textSecondary">
          {t('prepaid.packages.allowSharingHint')}
        </Text>
        <View style={styles.chips}>
          {users.map((u) => (
            <Chip key={u.id} icon="x" label={u.name} selected onPress={() => setUsers(users.filter((x) => x.id !== u.id))} testID={`share-remove-${u.name}`} />
          ))}
        </View>
        <CustomerPicker
          value={null}
          onChange={(c) => {
            if (c && c.id !== customerId && !users.some((u) => u.id === c.id)) setUsers([...users, { id: c.id, name: c.name }]);
          }}
          guestName=""
          onGuestName={() => undefined}
        />
        {reasonField}
        <FormError error={share.error} />
        <Button
          label={t('common.save')}
          disabled={!reasonOk}
          loading={share.isPending}
          onPress={async () => {
            // The front desk with a manager's or the owner's PIN; the owner or a manager with the reason (Arafath, 17 Dec).
            const pin = levelOf(role, 'sharePackage') === 'pin';
            const summary = `${t('prepaid.packages.whoCanUse')} · ${step.pkg.name}`;
            const approved = pin ? await approval.ask({ action: 'package_users', reason: reason.trim(), summary }) : null;
            if (pin && !approved) return;
            share.mutate({ customer_package_id: step.pkg.id, customer_ids: users.map((u) => u.id), reason: reason.trim(), approval_id: approved?.id }, { onSuccess: saved });
          }}
          testID="prepaid-share-save"
        />
        {approval.sheet}
      </View>
    );
  }

  if (step.kind === 'cancel') {
    const m = step.membership;
    const amount = m.month_refund_minor ?? 0;
    // No money back: owner or manager. This month's money back: whoever can refund a sale.
    const mayCancel = can(role, 'manageBalances');
    const mayRefund = can(role, 'refund') && amount > 0;
    const refunding = refundMonth || !mayCancel;
    const send = (approval_id?: string) =>
      cancel.mutateAsync(
        { customer_membership_id: m.id, reason: reason.trim(), refund: refunding, ...(refunding ? { method, idempotency_key: key, approval_id } : {}) },
        { onSuccess: () => (refunding ? done(t('sales.refunded', { amount: formatMoney(amount) })) : saved()) },
      );
    return (
      <View style={styles.form}>
        <Text variant="bodyStrong">{t('prepaid.memberships.cancelConfirm')}</Text>
        <Text variant="small" color="textSecondary">
          {t('prepaid.memberships.cancelHint')}
        </Text>
        {mayRefund && mayCancel ? (
          <SwitchRow
            label={`${t('prepaid.memberships.refundThisMonth')} · ${formatMoney(amount)}`}
            value={refundMonth}
            onChange={setRefundMonth}
            testID="prepaid-refund-month"
          />
        ) : null}
        {refunding ? methodField : null}
        {reasonField}
        <RefundLoyaltyNote warning={refunding ? warning : null} />
        <FormError error={cancel.error} />
        <Button
          label={refunding ? `${t('prepaid.memberships.refundThisMonth')} · ${formatMoney(amount)}` : t('prepaid.memberships.cancel')}
          variant="danger"
          disabled={!reasonOk || (refunding && !mayRefund)}
          loading={cancel.isPending}
          onPress={() => void (refunding ? withRefundRule(amount, send) : send().catch(() => undefined))}
          testID="prepaid-cancel-confirm"
        />
        {approval.sheet}
      </View>
    );
  }

  const n = count ?? 0;
  const send = (approval_id?: string) =>
    adjust.mutateAsync({ customer_id: customerId, kind: step.type, delta: step.sign * n, reason: reason.trim(), approval_id }, { onSuccess: saved });
  const label = t(step.type === 'stamps' ? 'prepaid.loyalty.stamps' : 'prepaid.loyalty.points');
  return (
    <View style={styles.form}>
      <WholeField label={label} value={count} max={step.type === 'stamps' ? 100 : 100000} onChange={setCount} testID="prepaid-loyalty-count" />
      {reasonField}
      <FormError error={adjust.error} />
      <Button
        label={t('common.save')}
        disabled={n <= 0 || !reasonOk}
        loading={adjust.isPending}
        onPress={async () => {
          const pin = levelOf(role, 'adjustLoyalty') === 'pin';
          const approved = pin ? await approval.ask({ action: 'loyalty', amount: n, reason: reason.trim(), summary: t('prepaid.approvals.loyalty', { count: n }) }) : null;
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
