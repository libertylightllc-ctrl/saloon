/** The guests of a group on its private link (Release 7 A-2): each with their time, person and services; change or cancel one. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, StatusPill, Text } from '@/ui';

import { useCancelBooking, type MyBooking } from './api';
import { BookedServices } from './BookedServices';
import { ChangeTime } from './ChangeTime';

export function MyGuests({ token, booking: b, currency, onChanged }: { token: string; booking: MyBooking; currency: CurrencyCode; onChanged: (when: string) => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const cancel = useCancelBooking(token);
  const [asking, setAsking] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const guests = b.guests ?? [];
  const several = guests.filter((g) => g.status === 'booked').length > 1;
  return (
    <>
      {guests.map((g) => (
        <View key={g.id} style={styles.guest} testID={`my-guest-${g.name}`}>
          <View style={styles.line}>
            <Text variant="bodyStrong" style={styles.flex}>
              {g.name}
            </Text>
            {g.status !== 'booked' ? <StatusPill tone="neutral" label={t(`booking.status.${g.status}`)} /> : null}
          </View>
          <Text variant="small" color="textSecondary">
            {[dates.at(g.scheduled_at, b.salon.timezone, 'HH:mm'), g.staff_name ? t('booking.with', { name: g.staff_name }) : null].filter(Boolean).join(' · ')}
          </Text>
          <BookedServices services={g.services} currency={currency} />
          {moving === g.id ? (
            <ChangeTime
              token={token}
              booking={b}
              guest={g}
              onClose={() => setMoving(null)}
              onDone={(when) => {
                setMoving(null);
                onChanged(when);
              }}
            />
          ) : several && g.status === 'booked' ? (
            <View style={styles.buttons}>
              {b.can_change ? <Button label={t('groups.moveOne', { name: g.name })} variant="ghost" size="sm" onPress={() => setMoving(g.id)} testID={`my-guest-move-${g.name}`} /> : null}
              {b.can_cancel ? (
                <Button
                  label={asking === g.id ? t('booking.cancelConfirm') : t('groups.cancelOne', { name: g.name })}
                  variant={asking === g.id ? 'secondary' : 'ghost'}
                  size="sm"
                  loading={cancel.isPending && cancel.variables === g.id}
                  onPress={() => (asking === g.id ? cancel.mutate(g.id, { onSettled: () => setAsking(null) }) : setAsking(g.id))}
                  testID={`my-guest-cancel-${g.name}`}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
      <FormError error={cancel.error} />
    </>
  );
}

const styles = StyleSheet.create({
  guest: { gap: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  flex: { flex: 1 },
});
