/** The pets of a booking on the family's private link (Release 6): each with its time, its groomer, where it is and its services. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, StatusPill, Text } from '@/ui';

import { useCancelBooking, type MyBooking } from './api';

export function MyPets({ token, booking: b, currency }: { token: string; booking: MyBooking; currency: CurrencyCode }) {
  const { t } = useTranslation();
  const dates = useDates();
  const cancel = useCancelBooking(token);
  const [asking, setAsking] = useState<string | null>(null);
  const pets = b.pets ?? [];
  const open = pets.filter((p) => p.status === 'booked');
  return (
    <>
      {pets.map((p) => (
        <View key={p.id} style={styles.pet} testID={`my-pet-${p.name}`}>
          <View style={styles.line}>
            <Text variant="bodyStrong" style={styles.flex}>
              {p.name}
            </Text>
            {p.picked_up_at ? (
              <StatusPill tone="neutral" label={t('pets.steps.pickedUp')} />
            ) : p.ready_at ? (
              <StatusPill tone="success" label={t('pets.steps.ready')} />
            ) : p.status !== 'booked' ? (
              <StatusPill tone="neutral" label={t(`booking.status.${p.status}`)} />
            ) : null}
          </View>
          <Text variant="small" color="textSecondary">
            {[dates.at(p.scheduled_at, b.salon.timezone, 'HH:mm'), p.staff_name ? t('booking.with', { name: p.staff_name }) : null].filter(Boolean).join(' · ')}
          </Text>
          {p.services.map((s) => (
            <View key={s.name} style={styles.line}>
              <Text style={styles.flex}>{s.name}</Text>
              <Text tabular>{formatMoney(s.price_minor, currency)}</Text>
            </View>
          ))}
          {b.group && b.can_cancel && open.length > 1 && p.status === 'booked' ? (
            <Button
              label={t(asking === p.id ? 'booking.cancelConfirm' : 'pets.online.cancelOne', { name: p.name })}
              variant={asking === p.id ? 'secondary' : 'ghost'}
              size="sm"
              loading={cancel.isPending && cancel.variables === p.id}
              onPress={() => (asking === p.id ? cancel.mutate(p.id, { onSettled: () => setAsking(null) }) : setAsking(p.id))}
              testID={`my-pet-cancel-${p.name}`}
            />
          ) : null}
        </View>
      ))}
      <FormError error={cancel.error} />
    </>
  );
}

const styles = StyleSheet.create({
  pet: { gap: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
