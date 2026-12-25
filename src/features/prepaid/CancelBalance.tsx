import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Card, FormError, MoneyInput, Text, useToast } from '@/ui';

import type { RefundMethod } from './balances';
import { MethodTabs, ReasonField } from './member/stepParts';
import { useCancelBalance, usePackageLimit, type BalanceRef } from './openingBalance';

/** The owner cancels a balance brought in: what is left, the most that can be given back, how much was, and why. */
export function CancelBalance({
  title,
  balance,
  left,
  onDone,
}: {
  title: string;
  balance: BalanceRef;
  /** A gift card's money left. A package's is worked out from its visits. */
  left?: Minor;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const cancel = useCancelBalance(business.id, branch.id);
  const pkg = usePackageLimit('customer_package_id' in balance ? balance.customer_package_id : null);
  const limit = left !== undefined ? { value: left, most: left } : pkg.limit;
  const [back, setBack] = useState<Minor | null>(null);
  const [method, setMethod] = useState<RefundMethod>('cash');
  const [reason, setReason] = useState('');
  const over = limit !== null && (back ?? -1) > limit.most;
  return (
    <View style={styles.form} testID="cancel-balance">
      <Text variant="bodyStrong">{title}</Text>
      <Text color="textSecondary">{t('openingBalance.hint')}</Text>
      {limit ? (
        <Card variant="tinted" style={styles.card}>
          <Text testID="cancel-balance-left">{t('openingBalance.left', { amount: formatMoney(limit.value) })}</Text>
          <Text variant="bodyStrong" testID="cancel-balance-most">
            {t(limit.most > limit.value ? 'openingBalance.mostTax' : 'openingBalance.most', { amount: formatMoney(limit.most) })}
          </Text>
        </Card>
      ) : null}
      <MoneyInput
        label={t('openingBalance.back')}
        hint={t('openingBalance.backHint')}
        value={back}
        onChange={setBack}
        error={over ? t('errors.too_much_given_back') : undefined}
        testID="cancel-balance-back"
      />
      {back ? <MethodTabs value={method} onChange={setMethod} /> : null}
      <ReasonField value={reason} onChange={setReason} />
      <FormError error={cancel.error ?? pkg.error} />
      <Button
        label={t('openingBalance.cancel')}
        variant="danger"
        disabled={!limit || back === null || over || reason.trim().length < 3}
        loading={cancel.isPending}
        onPress={() =>
          cancel.mutate(
            { ...balance, reason: reason.trim(), given_back_minor: back ?? 0, method: back ? method : undefined },
            {
              onSuccess: () => {
                toast(t('openingBalance.done'));
                onDone();
              },
            },
          )
        }
        testID="cancel-balance-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: spacing.md }, card: { gap: spacing.xs } });
