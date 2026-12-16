/**
 * One leave. The owner or a manager of the person's branch approves or declines a request (the pay can change, and a
 * reply goes back with the alert), changes the pay of a leave, or cancels it; a manager never decides their own. The
 * person withdraws a request not decided yet.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, StatusPill, Text, TextField, useToast } from '@/ui';

import { LEAVE_PAYS, useCancelLeave, useChangeLeavePay, useDecideLeave, type Leave, type LeavePay } from './api';
import type { BookingsTarget } from './LeaveFormSheet';
import { STATUS_TONE, useLeaveWords } from './labels';
import { Choice, Field } from './parts';

export function LeaveSheet({
  leave,
  onClose,
  onBookings,
}: {
  leave: Leave | null;
  onClose: () => void;
  onBookings: (target: BookingsTarget) => void;
}) {
  const words = useLeaveWords();
  return (
    <BottomSheet open={leave !== null} onClose={onClose} title={leave ? words.typeName(leave.leave_types) : ''}>
      {leave ? <LeaveDetail key={leave.id} leave={leave} onDone={onClose} onBookings={onBookings} /> : null}
    </BottomSheet>
  );
}

function LeaveDetail({ leave, onDone, onBookings }: { leave: Leave; onDone: () => void; onBookings: (target: BookingsTarget) => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const words = useLeaveWords();
  const { business, branch, member, role } = useWorkspace();
  const name = leave.employees?.full_name ?? '';
  const own = leave.employees?.member_id === member.id;
  const decides = can(role, 'manageRoster') && (role === 'owner' || !own);
  const open = leave.status === 'requested' || leave.status === 'approved';
  const [pay, setPay] = useState<LeavePay>(leave.pay);
  const [note, setNote] = useState('');
  const decide = useDecideLeave(business.id, branch.id);
  const changePay = useChangeLeavePay(business.id, branch.id);
  const cancel = useCancelLeave(business.id, branch.id);
  const busy = decide.isPending || changePay.isPending || cancel.isPending;

  const onDecide = (approve: boolean) =>
    decide.mutate(
      { id: leave.id, approve, pay: approve && pay !== leave.pay ? pay : undefined, note: note.trim() },
      {
        onSuccess: (res) => {
          toast(t(approve ? 'leave.toast.approved' : 'leave.toast.declined', { name }));
          onDone();
          if (approve && res.bookings.length > 0) onBookings({ id: leave.id, name });
        },
      },
    );

  return (
    <>
      {!own || decides ? <Text variant="h4">{name}</Text> : null}
      <Text>{`${words.range(leave)} · ${words.length(leave)}`}</Text>
      <View style={styles.badges}>
        <StatusPill tone={STATUS_TONE[leave.status]} label={words.status(leave.status)} />
        <StatusPill tone="neutral" label={words.pay(leave.pay)} />
      </View>
      {/* A note the person wrote with their request, or one the owner or a manager wrote when adding it. */}
      {leave.note ? (
        <Text color="textSecondary">
          {leave.requested_by && leave.requested_by === leave.employees?.member_id
            ? t('leave.askedBy', { name, note: leave.note })
            : t('leave.noteLine', { note: leave.note })}
        </Text>
      ) : null}
      {leave.decision_note ? <Text color="textSecondary">{t('leave.replied', { note: leave.decision_note })}</Text> : null}

      {decides && open ? (
        <Field label={t('leave.fields.pay')} hint={t('leave.payHint')}>
          <Choice options={LEAVE_PAYS.map((key) => ({ key, label: words.pay(key) }))} value={pay} onChange={setPay} testID="leave-detail-pay" />
        </Field>
      ) : null}
      {decides && open ? (
        <TextField
          label={leave.status === 'requested' ? t('leave.fields.note') : t('leave.fields.reason')}
          hint={t(leave.status === 'requested' ? 'leave.fields.replyHint' : 'leave.fields.reasonHint', { name })}
          value={note}
          onChangeText={setNote}
          maxLength={300}
          testID="leave-detail-note"
        />
      ) : null}
      {can(role, 'manageRoster') && own && role !== 'owner' && open ? <Text color="textSecondary">{t('leave.ownLeave')}</Text> : null}

      <FormError error={decide.error ?? changePay.error ?? cancel.error} />

      {decides && leave.status === 'requested' ? (
        <View style={styles.actions}>
          <Button label={t('leave.approve')} onPress={() => onDecide(true)} loading={decide.isPending} disabled={busy} testID="leave-approve" />
          <Button label={t('leave.decline')} variant="outline" onPress={() => onDecide(false)} disabled={busy} testID="leave-decline" />
        </View>
      ) : null}
      {decides && leave.status === 'approved' ? (
        <View style={styles.actions}>
          {pay !== leave.pay ? (
            <Button
              label={t('leave.savePay')}
              onPress={() =>
                changePay.mutate(
                  { id: leave.id, pay },
                  {
                    onSuccess: () => {
                      toast(t('leave.toast.paySaved'));
                      onDone();
                    },
                  },
                )
              }
              loading={changePay.isPending}
              disabled={busy}
              testID="leave-save-pay"
            />
          ) : null}
          <Button label={t('leave.bookingsButton')} variant="outline" onPress={() => onBookings({ id: leave.id, name })} disabled={busy} testID="leave-bookings" />
          <Button
            label={t('leave.cancelLeave')}
            variant="danger"
            onPress={() =>
              cancel.mutate(
                { id: leave.id, reason: note.trim() },
                {
                  onSuccess: () => {
                    toast(t('leave.toast.cancelled'));
                    onDone();
                  },
                },
              )
            }
            loading={cancel.isPending}
            disabled={busy}
            testID="leave-cancel"
          />
        </View>
      ) : null}
      {own && leave.status === 'requested' && !decides ? (
        <Button
          label={t('leave.withdraw')}
          variant="outline"
          onPress={() =>
            cancel.mutate(
              { id: leave.id },
              {
                onSuccess: () => {
                  toast(t('leave.toast.withdrawn'));
                  onDone();
                },
              },
            )
          }
          loading={cancel.isPending}
          testID="leave-withdraw"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  actions: { gap: spacing.sm },
});
