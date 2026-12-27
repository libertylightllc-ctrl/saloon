/**
 * The customer's own booking → Change Time (Release 1): the same services and person, free times only, up to 30 days
 * ahead and until the salon's free-cancel cut-off. The salon is told "Moved by the customer online".
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, SectionHeader, Text } from '@/ui';

import { useChangeTime, useMoveTimes, type MyBooking } from './api';
import { dayCount, DayChips, TimeGrid } from './BookingPickers';

/** Today and the 30 days after it, as the database allows until the salon has a rule of its own (Release 7). */
const CHANGE_DAYS = 31;

export function ChangeTime({
  token,
  booking: b,
  guest,
  onClose,
  onDone,
}: {
  token: string;
  booking: MyBooking;
  /** One guest of a group (Release 7): only their time. */
  guest?: { id: string; name: string };
  onClose: () => void;
  onDone: (when: string) => void;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const [day, setDay] = useState<BusinessDate | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const times = useMoveTimes(token, day, guest?.id);
  const change = useChangeTime(token, guest?.id);
  const tz = b.salon.timezone;

  return (
    <Card variant="outlined" style={styles.card} testID="change-time">
      <SectionHeader title={guest ? t('groups.moveOne', { name: guest.name }) : t('booking.changeTitle')} />
      <DayChips
        page={b}
        value={day}
        ahead={dayCount(b.salon.days_ahead, CHANGE_DAYS)}
        onChange={(d) => {
          setDay(d);
          setTime(null);
        }}
      />
      {day ? (
        <QueryState query={times}>
          {(list) =>
            list.length ? (
              <TimeGrid slots={list} day={day} timeZone={tz} value={time} onChange={setTime} />
            ) : (
              <Text color="textSecondary" testID="change-no-times">
                {t('booking.noTimes')}
              </Text>
            )
          }
        </QueryState>
      ) : null}
      <FormError error={change.error} />
      <View style={styles.buttons}>
        <Button
          label={t('booking.changeConfirm')}
          disabled={!time}
          loading={change.isPending}
          onPress={() =>
            time &&
            change.mutate(time, {
              onSuccess: (r) => onDone(dates.at(r.scheduled_at, tz, 'EEEE d MMMM · HH:mm')),
              onError: () => setTime(null),
            })
          }
          testID="change-confirm"
        />
        <Button label={t('booking.keepTime')} variant="ghost" onPress={onClose} testID="change-keep" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  buttons: { gap: spacing.sm },
});
