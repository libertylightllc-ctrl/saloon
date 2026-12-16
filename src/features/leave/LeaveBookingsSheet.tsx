/**
 * After leave is added or approved: the person's bookings and waiting visits on those days (that half only, for a half
 * day), each with Move. Move opens the booking's own Move sheet on the queue.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, ListRow, QueryState, Text } from '@/ui';

import { useLeaveBookings } from './api';
import type { BookingsTarget } from './LeaveFormSheet';

export function LeaveBookingsSheet({ target, onClose }: { target: BookingsTarget | null; onClose: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business } = useWorkspace();
  const bookings = useLeaveBookings(business.id, target?.id ?? null);
  return (
    <BottomSheet open={target !== null} onClose={onClose} title={t('leave.bookings.title')}>
      {target ? (
        <>
          <QueryState query={bookings} isEmpty={(rows) => rows.length === 0} empty={<Text color="textSecondary">{t('leave.bookings.none')}</Text>}>
            {(rows) => (
              <View style={styles.list} testID="leave-bookings-list">
                <Text>{t('leave.bookings.body', { name: target.name })}</Text>
                {rows.map((b) => (
                  <ListRow
                    key={b.appointment_id}
                    testID={`leave-booking-${b.appointment_id}`}
                    title={b.customer_name ?? t('queue.guest')}
                    meta={[dates.at(b.scheduled_at, business.timezone, 'EEE d MMM · HH:mm')]}
                    trailing={
                      <Button
                        label={t('leave.bookings.move')}
                        variant="row"
                        size="sm"
                        onPress={() => {
                          onClose();
                          router.push({ pathname: '/queue', params: { move: b.appointment_id } });
                        }}
                        testID={`leave-booking-move-${b.appointment_id}`}
                      />
                    }
                  />
                ))}
              </View>
            )}
          </QueryState>
          <Button label={t('common.done')} variant="outline" onPress={onClose} testID="leave-bookings-done" />
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
});
