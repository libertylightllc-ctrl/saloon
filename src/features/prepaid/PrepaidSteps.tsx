/**
 * The customer page's steps on packages, memberships and loyalty (Release 3), each in a sheet: refund unused sessions
 * and Refund This Month follow the sale-refund rule (the front desk with a PIN; a manager's own sale with a second
 * person's PIN) and say first what they take back that was already used; stamps or points by hand, and who can use a
 * shared package, need a reason, and the front desk a PIN. Release 3.1: Pause, and the minimum months on Cancel
 * (member/). The database decides and logs.
 */
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { CustomerPicker } from '@/features/customers/CustomerPicker';
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { levelOf } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, DateField, FormError, Text, useToast } from '@/ui';

import {
  unusedValue,
  useExtendPackage,
  useRefundPackage,
  useSetPackageUsers,
  type CustomerMembership,
  type CustomerPackage,
  type LoyaltyKind,
  type RefundMethod,
} from './balances';
import { CancelBalance } from './CancelBalance';
import { CancelForm } from './member/CancelForm';
import { LoyaltyForm } from './member/LoyaltyForm';
import { PauseForm } from './member/PauseForm';
import { MethodTabs, ReasonField, useRefundRule } from './member/stepParts';
import { RefundLoyaltyNote, useRefundLoyaltyWarning } from './refundLoyalty';

export type PrepaidStep =
  | { kind: 'refund'; pkg: CustomerPackage }
  | { kind: 'extend'; pkg: CustomerPackage }
  | { kind: 'share'; pkg: CustomerPackage }
  | { kind: 'cancelBalance'; pkg: CustomerPackage }
  | { kind: 'cancel'; membership: CustomerMembership }
  | { kind: 'pause'; membership: CustomerMembership }
  | { kind: 'loyalty'; type: LoyaltyKind; sign: 1 | -1 };

type PackageStep = Exclude<Extract<PrepaidStep, { pkg: CustomerPackage }>, { kind: 'cancelBalance' }>;

function useTitle(step: PrepaidStep | null): string {
  const { t } = useTranslation();
  switch (step?.kind) {
    case 'refund':
      return t('prepaid.packages.refundUnused');
    case 'extend':
      return t('prepaid.packages.newEndDate');
    case 'share':
      return t('prepaid.packages.whoCanUse');
    case 'cancelBalance':
      return t('openingBalance.cancel');
    case 'cancel':
      return t('prepaid.memberships.cancel');
    case 'pause':
      return t('prepaid.pause.title');
    case 'loyalty':
      return t(
        `prepaid.loyalty.${step.sign > 0 ? 'add' : 'takeAway'}${step.type === 'stamps' ? 'Stamps' : 'Points'}`,
      );
    default:
      return '';
  }
}

/** Each form is mounted when its sheet opens, so the reason and the idempotency key start fresh. */
export function PrepaidSteps({
  step,
  customerId,
  customerName,
  onClose,
}: {
  step: PrepaidStep | null;
  customerId: string;
  customerName: string;
  onClose: () => void;
}) {
  const title = useTitle(step);
  return (
    <BottomSheet open={step !== null} onClose={onClose} title={title}>
      {step?.kind === 'pause' ? <PauseForm m={step.membership} onDone={onClose} /> : null}
      {step?.kind === 'cancel' ? (
        <CancelForm m={step.membership} customerName={customerName} onDone={onClose} />
      ) : null}
      {step?.kind === 'cancelBalance' ? (
        <CancelBalance title={step.pkg.name} balance={{ customer_package_id: step.pkg.id }} onDone={onClose} />
      ) : null}
      {step?.kind === 'loyalty' ? (
        <LoyaltyForm step={step} customerId={customerId} onDone={onClose} />
      ) : null}
      {step?.kind === 'refund' || step?.kind === 'extend' || step?.kind === 'share' ? (
        <PackageForm
          step={step}
          customerId={customerId}
          customerName={customerName}
          onDone={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}

function PackageForm({
  step,
  customerId,
  customerName,
  onDone,
}: {
  step: PackageStep;
  customerId: string;
  customerName: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, role } = useWorkspace();
  const rule = useRefundRule(customerName);
  const refund = useRefundPackage(business.id, branch.id);
  const extend = useExtendPackage(business.id, branch.id);
  const share = useSetPackageUsers(business.id, branch.id);
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<RefundMethod>('cash');
  const [key] = useState(() => Crypto.randomUUID());
  const [date, setDate] = useState<BusinessDate | ''>(step.pkg.valid_until ?? '');
  const [users, setUsers] = useState(step.pkg.users);
  const reasonOk = reason.trim().length >= 3;
  const amount = unusedValue(step.pkg.items);
  // What refunding the unused sessions would take back that was already used.
  const warning = useRefundLoyaltyWarning(
    branch.id,
    { customer_package_id: step.kind === 'refund' ? step.pkg.id : '' },
    step.kind === 'refund' ? amount : null,
  );
  const done = (message: string) => {
    toast(message);
    onDone();
  };
  const saved = () => done(t('compliance.saved'));

  if (step.kind === 'refund') {
    const left = step.pkg.items.reduce((n, i) => n + i.left, 0);
    const send = (approval_id?: string) =>
      refund.mutateAsync(
        {
          customer_package_id: step.pkg.id,
          method,
          reason: reason.trim(),
          idempotency_key: key,
          approval_id,
        },
        { onSuccess: (r) => done(t('sales.refunded', { amount: formatMoney(r.amount_minor) })) },
      );
    return (
      <View style={styles.form}>
        <Text variant="bodyStrong">
          {t('prepaid.packages.refundConfirm', { count: left, amount: formatMoney(amount) })}
        </Text>
        <MethodTabs value={method} onChange={setMethod} />
        <ReasonField value={reason} onChange={setReason} />
        <RefundLoyaltyNote warning={warning} />
        <FormError error={refund.error} />
        <Button
          label={t('sales.refund')}
          variant="danger"
          disabled={!reasonOk}
          loading={refund.isPending}
          onPress={() => void rule.run({ amount, reason: reason.trim(), warning }, send)}
          testID="prepaid-refund-confirm"
        />
        {rule.approval.sheet}
      </View>
    );
  }

  if (step.kind === 'extend') {
    return (
      <View style={styles.form}>
        <Text variant="bodyStrong">{step.pkg.name}</Text>
        <DateField
          label={t('prepaid.packages.newEndDate')}
          value={date}
          min={step.pkg.valid_until ? shiftBusinessDate(step.pkg.valid_until, 1) : undefined}
          onChange={setDate}
          testID="prepaid-end-date"
        />
        <FormError error={extend.error} />
        <Button
          label={t('common.save')}
          disabled={!date || date === step.pkg.valid_until}
          loading={extend.isPending}
          onPress={() =>
            extend.mutate(
              { customer_package_id: step.pkg.id, valid_until: date as BusinessDate },
              { onSuccess: saved },
            )
          }
          testID="prepaid-extend-save"
        />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <Text variant="small" color="textSecondary">
        {t('prepaid.packages.allowSharingHint')}
      </Text>
      <View style={styles.chips}>
        {users.map((u) => (
          <Chip
            key={u.id}
            icon="x"
            label={u.name}
            selected
            onPress={() => setUsers(users.filter((x) => x.id !== u.id))}
            testID={`share-remove-${u.name}`}
          />
        ))}
      </View>
      <CustomerPicker
        value={null}
        onChange={(c) => {
          if (c && c.id !== customerId && !users.some((u) => u.id === c.id))
            setUsers([...users, { id: c.id, name: c.name }]);
        }}
        guestName=""
        onGuestName={() => undefined}
      />
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={share.error} />
      <Button
        label={t('common.save')}
        disabled={!reasonOk}
        loading={share.isPending}
        onPress={async () => {
          // The front desk with a manager's or the owner's PIN; the owner or a manager with the reason (the owner, 17 Dec).
          const pin = levelOf(role, 'sharePackage') === 'pin';
          const summary = `${t('prepaid.packages.whoCanUse')} · ${step.pkg.name}`;
          const approved = pin
            ? await rule.approval.ask({ action: 'package_users', reason: reason.trim(), summary })
            : null;
          if (pin && !approved) return;
          share.mutate(
            {
              customer_package_id: step.pkg.id,
              customer_ids: users.map((u) => u.id),
              reason: reason.trim(),
              approval_id: approved?.id,
            },
            { onSuccess: saved },
          );
        }}
        testID="prepaid-share-save"
      />
      {rule.approval.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
