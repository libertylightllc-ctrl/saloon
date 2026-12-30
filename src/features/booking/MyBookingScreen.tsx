/**
 * saloqo.com/booking/<token>: the customer's own booking, opened right after booking and from its saved link. Shows
 * when and what; directions, a call, a WhatsApp message to the salon from the customer's own WhatsApp (free); change
 * the time or cancel before the salon's cut-off.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { addressText } from '@/features/home/address';
import { bookingEndpoint, isStandalone } from '@/features/webPush/webPush';
import { isCurrency } from '@/lib/currencies';
import { businessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing, ThemeProvider } from '@/theme';
import { Button, Card, EmptyState, FormError, HeaderBand, Icon, QueryState, Screen, StatusPill, Text } from '@/ui';

import { ApprovalNote } from './ApprovalNote';
import { useCancelBooking, useMyBooking, type MyBooking } from './api';
import { BookedServices } from './BookedServices';
import { BOOKING_WIDTH } from './BookingLayout';
import { CallSalon, canCall } from './CallSalon';
import { ChangeTime } from './ChangeTime';
import { LinkBalancesCard } from './LinkBalances';
import { HoursNotices } from './HoursNotices';
import { MyGuests } from './MyGuests';
import { MyPets } from './MyPets';
import { RemindMe } from './RemindMe';
import { SalonCard } from './SalonCard';
import { SalonTime } from './SalonTime';

export function MyBookingScreen({ token }: { token: string }) {
  const { t } = useTranslation();
  const booking = useMyBooking(token);
  return (
    <QueryState query={booking}>
      {(b) =>
        b ? (
          <ThemeProvider mode={b.salon.mode}>
            <BookingDetails token={token} booking={b} />
          </ThemeProvider>
        ) : (
          <Screen header={<HeaderBand title={t('booking.mine')} />}>
            <EmptyState illustration="no-results" message={t('booking.linkNotFound')} />
          </Screen>
        )
      }
    </QueryState>
  );
}

function BookingDetails({ token, booking: b }: { token: string; booking: MyBooking }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const cancel = useCancelBooking(token);
  const [confirm, setConfirm] = useState(false);
  const [changing, setChanging] = useState(false);
  const [changed, setChanged] = useState<string | null>(null);
  const currency = isCurrency(b.salon.currency) ? b.salon.currency : 'USD';
  const when = dates.at(b.scheduled_at, b.salon.timezone, 'EEEE d MMMM · HH:mm');
  // Its day is over and nobody finished it: said plainly, with a new booking to make.
  const passed = ['booked', 'waiting', 'in_progress'].includes(b.status) && businessDate(new Date(b.scheduled_at), b.salon.timezone) < b.salon.today;
  const booked = b.status === 'booked' && !passed;
  // Release 7: a request the salon has yet to confirm, and one it did not.
  const asked = booked && b.approval === 'waiting';
  const refused = b.approval === 'declined' || b.approval === 'timed_out' ? b.approval : null;
  const heading = passed ? 'booking.passed' : asked ? 'booking.approval.waiting' : refused ? (`booking.approval.${refused}` as const) : booked ? 'booking.booked' : (`booking.status.${b.status}` as const);
  // Opened from its own icon, or on a device that gets its reminders: the way back is there already.
  const [kept] = useState(() => isStandalone() || bookingEndpoint(token) !== null);
  const tooLate = booked && !b.can_cancel && !changing;
  // Several pets, or a group of guests (Release 7): each with their own line.
  const each = b.pets?.length ? b.pets : (b.guests ?? []);
  const message = t('booking.whatsappText', {
    name: b.customer_name ?? '',
    services: each.length
      ? each.map((p) => `${p.name}: ${p.services.map((s) => s.name).join(', ')}`).join('; ')
      : b.services.map((s) => s.name).join(', '),
    when,
  });

  return (
    <Screen centre={BOOKING_WIDTH} header={<HeaderBand title={t('booking.mine')} subtitle={b.salon.business_name} />}>
      <View style={styles.body}>
        <Card variant="tinted" style={styles.card} testID="my-booking">
          <View style={styles.row}>
            <Icon name={asked ? 'hourglass' : booked ? 'circleCheck' : 'calendarX'} size={28} />
            <View style={styles.flex}>
              <Text variant="h3" testID="my-booking-status">{t(heading)}</Text>
              <Text weight="semibold" testID="my-booking-when">
                {when}
              </Text>
              <SalonTime timeZone={b.salon.timezone} at={b.scheduled_at} />
            </View>
            {/* A family's or a group's booking shows each one's own status below. */}
            {booked || passed || refused || each.length ? null : <StatusPill tone="neutral" label={t(`booking.status.${b.status}`)} />}
          </View>
          <ApprovalNote booking={b} />
          {b.pets?.length ? <MyPets token={token} booking={b} currency={currency} /> : null}
          {b.guests?.length ? <MyGuests token={token} booking={b} currency={currency} onChanged={setChanged} /> : null}
          {each.length ? null : <BookedServices services={b.services} currency={currency} />}
          {b.home ? (
            <>
              {b.home.fee_minor > 0 ? (
                <View style={styles.line}>
                  <Text style={styles.flex}>{t('homeVisits.travelFee')}</Text>
                  <Text tabular>{formatMoney(Number(b.home.fee_minor), currency)}</Text>
                </View>
              ) : null}
              <Text testID="my-booking-home">
                {`${t('homeVisits.message.atHome')}: ${addressText(b.home.address)}`}
              </Text>
              {b.status === 'booked' && b.home.on_my_way_at ? (
                <Text weight="semibold" testID="my-booking-on-the-way">
                  {t('homeVisits.steps.onTheWay', { time: dates.at(b.home.on_my_way_at, b.salon.timezone, 'HH:mm') })}
                </Text>
              ) : null}
            </>
          ) : null}
          {b.staff_name && !each.length ? <Text color="textSecondary">{t('booking.with', { name: b.staff_name })}</Text> : null}
          {passed ? <Text testID="my-booking-passed">{t('booking.passedHint')}</Text> : null}
          {booked && !kept ? (
            <Text variant="small" color="textSecondary" testID="booking-keep-link">
              {t('booking.keepLink')}
            </Text>
          ) : null}
        </Card>

        {booked && b.remind?.length ? <RemindMe token={token} times={b.remind} timeZone={b.salon.timezone} /> : null}
        {b.policy ? (
          <Card variant="outlined" style={styles.card} testID="my-booking-policy">
            <Text variant="bodyStrong">{t('policy.title')}</Text>
            <Text>{b.policy.words}</Text>
            {b.policy.ticked_at ? (
              <Text variant="small" color="textSecondary">
                {t('policy.agreedAt', { when: dates.at(b.policy.ticked_at, b.salon.timezone, 'd MMM yyyy · HH:mm') })}
              </Text>
            ) : null}
          </Card>
        ) : null}
        {booked ? (
          <CallSalon
            salon={b.salon}
            message={message}
            tooLate={tooLate ? (canCall(b.salon) ? t('booking.tooLate', { count: b.salon.cancel_cutoff_hours }) : t('booking.tooLateNoPhone')) : undefined}
          />
        ) : null}
        <SalonCard salon={b.salon} call={!booked} />
        <HoursNotices notices={b.salon.notices} today={b.salon.today} />

        {changed ? (
          <Card variant="tinted" style={styles.done} testID="booking-changed">
            <Icon name="circleCheck" size={20} />
            <Text weight="semibold" style={styles.flex}>
              {t('booking.changed', { when: changed })}
            </Text>
          </Card>
        ) : null}
        {booked && b.can_change && changing ? (
          <ChangeTime
            token={token}
            booking={b}
            onClose={() => setChanging(false)}
            onDone={(w) => {
              setChanging(false);
              setChanged(w);
            }}
          />
        ) : null}
        {booked && b.can_change && !changing && !confirm ? (
          <Button
            label={t('booking.changeTime')}
            icon="calendarClock"
            variant="outline"
            onPress={() => {
              setChanged(null);
              setChanging(true);
            }}
            testID="booking-change-time"
          />
        ) : null}
        {changing ? null : booked && b.can_cancel && confirm ? (
          <Card variant="outlined" style={styles.card}>
            <Text>{t('booking.cancelText', { when })}</Text>
            <Button
              label={t('booking.cancelConfirm')}
              loading={cancel.isPending}
              onPress={() => cancel.mutate(undefined, { onSettled: () => setConfirm(false) })}
              testID="booking-cancel-confirm"
            />
            <Button label={t('booking.keep')} variant="ghost" onPress={() => setConfirm(false)} />
          </Card>
        ) : booked && b.can_cancel ? (
          <Button label={t('booking.cancel')} icon="calendarX" variant="ghost" onPress={() => setConfirm(true)} testID="booking-cancel" />
        ) : null}
        {b.salon.slug ? (
          <Button
            label={t('booking.again')}
            icon="calendarPlus"
            variant="outline"
            onPress={() => router.push({ pathname: '/b/[slug]', params: { slug: b.salon.slug!, ...(b.pets?.length ? { from: token } : {}) } })}
            testID="booking-again"
          />
        ) : null}
        <FormError error={cancel.error} />
        <LinkBalancesCard balances={b.balances} />
      </View>

    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  line: { flexDirection: 'row', gap: spacing.md },
  done: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
