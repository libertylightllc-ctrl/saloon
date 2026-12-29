import type { ReactNode } from 'react';
/**
 * The bottom of the booking page: what it adds up to, and the one button: Book, Send Request when the salon confirms each
 * booking itself, or Join The Waitlist on a full day (Release 7).
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatDuration } from '@/lib/duration';
import { spacing } from '@/theme';
import { Button, Text } from '@/ui';

import type { BookingPage } from './api';
import type { PolicyPart } from './policy';
import type { WaitlistState } from './waitlistApi';

export function BookingFooter({ salon, when = null, summary, missing = null, policy, onPress, ready, loading, waitlist, error }: {
  salon: BookingPage['salon'];
  /** "Thu 31 Dec, 16:00 · Lina", once a time is chosen. */
  when?: string | null;
  /** "2 services · 45 min · AED 90.00"; null before anything is chosen. */
  summary: (string | null)[] | null;
  /** Something still to fill in, whatever the button does. */
  missing?: string | null;
  /** The cancellation policy to tick; joining the waitlist is not a booking and needs none. */
  policy: PolicyPart;
  onPress: () => void;
  ready: boolean;
  loading: boolean;
  waitlist: WaitlistState;
  /** Why it was not booked: here, beside the button just pressed. Under the form it was below what shows. */
  error: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.footer}>
      {error}
      {when ? (
        <Text weight="semibold" testID="booking-when">
          {when}
        </Text>
      ) : null}
      {summary ? (
        <Text color="textSecondary" testID="booking-summary">
          {summary.filter(Boolean).join(' · ')}
        </Text>
      ) : null}
      {missing ? <Text color="textSecondary">{missing}</Text> : null}
      {waitlist.offered ? (
        <Button label={t('booking.waitlist.join')} icon="hourglass" onPress={onPress} disabled={missing !== null} loading={waitlist.join.isPending} testID="booking-join-waitlist" />
      ) : (
        <>
          {salon.approve_first && ready ? (
            <Text variant="small" color="textSecondary" testID="booking-request-hint">
              {t('booking.approval.hint', { time: formatDuration(t, (salon.answer_hours ?? 12) * 60) })}
            </Text>
          ) : null}
          {ready && missing === null && !policy.ready ? (
            <Text color="textSecondary" testID="booking-policy-missing">
              {t('policy.tick')}
            </Text>
          ) : null}
          <Button label={t(salon.approve_first ? 'booking.approval.send' : 'booking.book')} onPress={onPress} disabled={!ready || missing !== null || !policy.ready} loading={loading} testID="booking-submit" />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ footer: { gap: spacing.sm } });
