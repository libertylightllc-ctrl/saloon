/**
 * Confirm or Decline a booking request (Release 7). Confirm saves at once; Decline asks for a reason first (the salon's
 * own note). Then the ready WhatsApp message, in the customer's language.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, TextField, useToast } from '@/ui';
import { errorCode } from '@/lib/errors';

import { useAnswerBooking, type Appointment } from './api';
import { SendBookingMessage } from './SendBookingMessage';

interface Open {
  item: Appointment;
  step: 'reason' | 'confirmed' | 'declined';
}

export function useAnswerRequest() {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch } = useWorkspace();
  const save = useAnswerBooking(branch.id);
  const [open, setOpen] = useState<Open | null>(null);
  const [reason, setReason] = useState('');
  const name = open?.item.customer_name ?? t('queue.guest');
  const close = () => {
    setOpen(null);
    setReason('');
    save.reset();
  };

  const answer = (item: Appointment, yes: boolean) => {
    save.reset();
    if (!yes) {
      setReason('');
      setOpen({ item, step: 'reason' });
      return;
    }
    save.mutate(
      { id: item.id, yes: true },
      { onSuccess: () => setOpen({ item, step: 'confirmed' }), onError: (e) => toast(t(`errors.${errorCode(e)}`), 'error') },
    );
  };

  return {
    answer,
    busyId: save.isPending ? save.variables.id : null,
    sheet: (
      <BottomSheet open={open !== null} onClose={close} title={open?.step === 'reason' ? t('requests.declineTitle') : t(open?.step === 'declined' ? 'requests.declined' : 'requests.confirmed')}>
        {open?.step === 'reason' ? (
          <View style={styles.stack}>
            <Text color="textSecondary">{t('requests.declineHint', { name })}</Text>
            <TextField label={t('requests.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="request-reason" />
            <FormError error={save.error} />
            <Button
              label={t('requests.decline')}
              variant="danger"
              loading={save.isPending}
              onPress={() => save.mutate({ id: open.item.id, yes: false, reason: reason.trim() || undefined }, { onSuccess: () => setOpen({ item: open.item, step: 'declined' }) })}
              testID="request-decline-confirm"
            />
          </View>
        ) : open ? (
          <View style={styles.stack} testID={`request-${open.step}`}>
            <Text color="textSecondary">{t(open.step === 'confirmed' ? 'requests.confirmedHint' : 'requests.declinedHint', { name })}</Text>
            <SendBookingMessage appointmentId={open.item.id} kind={open.step} />
            <Button label={t('common.done')} variant="ghost" onPress={close} testID="request-done" />
          </View>
        ) : null}
      </BottomSheet>
    ),
  };
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
