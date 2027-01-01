/**
 * Bookings still to come that no longer fit the hours: closed that day, outside the hours, in a break, or the person
 * is off. Each has Move, Cancel and a WhatsApp message in the customer's language. Saloqo never moves or cancels one by
 * itself.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useQueueAction } from '@/features/queue/api';
import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, FormError, QueryState, StatusPill, Text, useToast } from '@/ui';

import { useHoursBookings, type HoursBooking } from './api';

export function HoursBookingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const bookings = useHoursBookings(branch.id, open);
  // One just cancelled leaves the list; it stays here so its customer can still be told.
  const [cancelled, setCancelled] = useState<HoursBooking[]>([]);
  const close = () => {
    setCancelled([]);
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={close} title={t('hours.bookings.title')}>
      {open ? (
        <>
          <Text color="textSecondary">{t('hours.bookings.body')}</Text>
          {cancelled.map((b) => (
            <BookingCard key={b.id} booking={b} cancelled onLeave={close} />
          ))}
          <QueryState query={bookings} isEmpty={(rows) => rows.length === 0} empty={<Text testID="hours-bookings-none">{t('hours.bookings.none')}</Text>}>
            {(rows) => (
              <View style={styles.list} testID="hours-bookings-list">
                {rows.map((b) => (
                  <BookingCard key={b.id} booking={b} onLeave={close} onCancelled={() => setCancelled((all) => [...all, b])} />
                ))}
              </View>
            )}
          </QueryState>
          <Button label={t('common.done')} variant="outline" onPress={close} testID="hours-bookings-done" />
        </>
      ) : null}
    </BottomSheet>
  );
}

function BookingCard({ booking: b, cancelled = false, onLeave, onCancelled }: { booking: HoursBooking; cancelled?: boolean; onLeave: () => void; onCancelled?: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const action = useQueueAction(branch.id);
  const [asking, setAsking] = useState(false);
  const name = b.customer_name ?? t('queue.guest');
  return (
    <Card variant="outlined" padding={spacing.lg} style={styles.card} testID={`hours-booking-${b.id}`}>
      <View style={styles.head}>
        <Text variant="h4" style={styles.grow}>
          {name}
        </Text>
        <StatusPill tone={cancelled ? 'neutral' : 'warning'} label={cancelled ? t('status.cancelled') : t(`hours.bookings.reason.${b.reason}`)} />
      </View>
      <Text color="textSecondary">{[dates.at(b.scheduled_at, business.timezone, 'EEE d MMM · HH:mm'), b.staff_name].filter(Boolean).join(' · ')}</Text>
      {cancelled ? <SendBookingMessage appointmentId={b.id} kind="cancelled" /> : <SendBookingMessage appointmentId={b.id} kind="hours" />}
      {cancelled ? null : asking ? (
        <View style={styles.stack}>
          <Text>{t('hours.bookings.cancelAsk', { name })}</Text>
          <FormError error={action.error} />
          <View style={styles.row}>
            <Button
              label={t('queue.actions.cancel')}
              variant="danger"
              size="md"
              loading={action.isPending}
              onPress={() =>
                action.mutate(
                  // Kept with the booking and in the activity list, in English like the rest of that list.
                  { action: 'cancel', id: b.id, reason: 'The salon changed its hours', by: 'salon' },
                  {
                    onSuccess: () => {
                      toast(t('queue.toast.cancel', { name }));
                      onCancelled?.();
                    },
                  },
                )
              }
              testID={`hours-booking-cancel-yes-${b.id}`}
            />
            <Button label={t('common.back')} variant="outline" size="md" onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button
            label={t('leave.bookings.move')}
            variant="secondary"
            size="md"
            onPress={() => {
              onLeave();
              router.push({ pathname: '/queue', params: { move: b.id } });
            }}
            testID={`hours-booking-move-${b.id}`}
          />
          <Button label={t('queue.actions.cancel')} variant="outline" size="md" onPress={() => setAsking(true)} testID={`hours-booking-cancel-${b.id}`} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  grow: { flexGrow: 1 },
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
