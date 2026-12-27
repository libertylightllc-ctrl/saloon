/**
 * The Time step of the booking page, the same for every salon: what is still missing first, the free times, or a full day
 * with the salon's waitlist (Release 7). "You Are On The Waitlist" stays in sight until they leave it.
 */
import type { UseQueryResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AddOnGroup } from '@/features/catalog/addOns';
import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Chip, FormError, QueryState, SectionHeader, Text } from '@/ui';

import { TimeGrid } from './BookingPickers';
import { DAY_PARTS, type WaitlistState } from './waitlistApi';

export function TimeStep({ first, ask, addressFirst, slots, day, timeZone, value, onChange, waitlist, noTimes }: {
  /** Shown until the services and the day are chosen; null once they are. */
  first: string | null;
  /** A group of add-ons that must be answered: the visit's length hangs on it. */
  ask: AddOnGroup | null;
  addressFirst: boolean;
  slots: UseQueryResult<{ slot: string; starts_at: string }[]>;
  day: BusinessDate | null;
  timeZone: string;
  value: string | null;
  onChange: (startsAt: string) => void;
  waitlist: WaitlistState;
  /** Said on a full day, for a group; left out: as for one visit. */
  noTimes?: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('booking.steps.time')} />
      <OnTheWaitlist state={waitlist} />
      {first !== null || !day ? (
        <Text color="textSecondary">{first}</Text>
      ) : ask ? (
        <Text color="textSecondary" testID="booking-add-on-first">{t('addOns.askFirst', { group: ask.name })}</Text>
      ) : addressFirst ? (
        <Text color="textSecondary" testID="booking-home-first">{t('homeVisits.online.addressFirst')}</Text>
      ) : (
        <QueryState query={slots}>
          {(list) =>
            list.length ? (
              <TimeGrid slots={list} day={day} timeZone={timeZone} value={value} onChange={onChange} />
            ) : waitlist.offered ? (
              <FullDay state={waitlist} />
            ) : waitlist.joined?.day === day ? null : (
              <Text color="textSecondary" testID="booking-no-times">
                {noTimes ?? t('booking.noTimes')}
              </Text>
            )
          }
        </QueryState>
      )}
    </View>
  );
}

function FullDay({ state }: { state: WaitlistState }) {
  const { t } = useTranslation();
  return (
    <View style={styles.section} testID="booking-full-day">
      <Text>{t('booking.waitlist.full')}</Text>
      <Text weight="semibold">{t('booking.waitlist.when')}</Text>
      <View style={styles.chips}>
        {DAY_PARTS.map((p) => (
          <Chip key={p} label={t(`waitlist.parts.${p}`)} selected={state.part === p} onPress={() => state.setPart(p)} testID={`booking-part-${p}`} />
        ))}
      </View>
    </View>
  );
}

function OnTheWaitlist({ state }: { state: WaitlistState }) {
  const { t } = useTranslation();
  const dates = useDates();
  if (!state.joined) return null;
  return (
    <Card variant="tinted" style={styles.card} testID="booking-on-waitlist">
      <Text variant="h4">{t('booking.waitlist.on')}</Text>
      <Text>{t('booking.waitlist.onHint', { day: dates.day(state.joined.day, 'EEEE d MMMM') })}</Text>
      <Button label={t('booking.waitlist.leave')} variant="ghost" size="sm" loading={state.leave.isPending} onPress={() => state.leave.mutate()} testID="booking-waitlist-leave" />
      <FormError error={state.leave.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { gap: spacing.sm, alignItems: 'stretch' },
});
