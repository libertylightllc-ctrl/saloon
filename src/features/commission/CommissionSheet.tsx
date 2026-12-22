import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { MonthKey } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, TextField, useToast } from '@/ui';

import { useMarkCommissionPaid, useUndoCommissionPaid, type MonthLine } from './api';

/** One person's month: mark it paid (cash from the drawer, or bank), or undo it with a reason (owner). */
export function CommissionSheet({
  line,
  month,
  onClose,
}: {
  line: MonthLine | null;
  month: MonthKey;
  onClose: () => void;
}) {
  return (
    <BottomSheet open={line !== null} onClose={onClose} title={line?.full_name ?? ''}>
      {line?.payment_id ? (
        <Undo line={line} month={month} onDone={onClose} />
      ) : line ? (
        <Pay line={line} month={month} onDone={onClose} />
      ) : null}
    </BottomSheet>
  );
}

function Pay({ line, month, onDone }: { line: MonthLine; month: MonthKey; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const mark = useMarkCommissionPaid(business.id, branch.id);
  // Cash leaves the drawer, so only people who work the drawer pay in cash (the accountant pays by bank).
  const methods = can(role, 'countCash') ? (['cash', 'bank'] as const) : (['bank'] as const);
  return (
    <>
      <Text>
        {t('commission.payBody', {
          month: dates.day(`${month}-01`, 'MMMM yyyy'),
          amount: formatMoney(line.commission_minor),
        })}
      </Text>
      <Text variant="small" color="textSecondary">
        {t('commission.payHint')}
      </Text>
      <FormError error={mark.error} />
      <View style={styles.actions}>
        {methods.map((method) => (
          <Button
            key={method}
            label={t(`payroll.payBy.${method}`, { amount: formatMoney(line.commission_minor) })}
            variant={method === 'bank' ? 'primary' : 'outline'}
            size="md"
            loading={mark.isPending && mark.variables?.method === method}
            disabled={mark.isPending}
            onPress={() =>
              mark.mutate(
                { employee: line.employee_id, month, method },
                {
                  onSuccess: () => {
                    toast(t('payroll.paidToast', { name: line.full_name }));
                    onDone();
                  },
                },
              )
            }
            testID={`commission-pay-${method}`}
          />
        ))}
      </View>
    </>
  );
}

function Undo({ line, month, onDone }: { line: MonthLine; month: MonthKey; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const undo = useUndoCommissionPaid(business.id, branch.id);
  const [reason, setReason] = useState('');
  return (
    <>
      <Text>
        {t('commission.undoBody', {
          month: dates.day(`${month}-01`, 'MMMM yyyy'),
          amount: formatMoney(line.paid_minor),
        })}
      </Text>
      <TextField
        label={t('expenses.reverseReason')}
        value={reason}
        onChangeText={setReason}
        maxLength={200}
        testID="commission-undo-reason"
      />
      <FormError error={undo.error} />
      <Button
        label={t('commission.undo')}
        variant="danger"
        disabled={reason.trim().length < 3}
        loading={undo.isPending}
        onPress={() =>
          undo.mutate(
            { id: line.payment_id!, reason: reason.trim() },
            {
              onSuccess: () => {
                toast(t('commission.undone'));
                onDone();
              },
            },
          )
        }
        testID="commission-undo-confirm"
      />
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
