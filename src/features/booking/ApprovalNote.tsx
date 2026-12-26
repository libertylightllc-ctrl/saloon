/** Approve First (Release 7), on the customer's link: until when the salon answers, or what to do when it could not. */
import { useTranslation } from 'react-i18next';

import { useDates } from '@/lib/useDates';
import { Text } from '@/ui';

import type { MyBooking } from './api';

export function ApprovalNote({ booking: b }: { booking: MyBooking }) {
  const { t } = useTranslation();
  const dates = useDates();
  if (b.approval === 'waiting' && b.status === 'booked') {
    return (
      <Text testID="my-booking-waiting">
        {b.approval_until ? t('booking.approval.until', { when: dates.at(b.approval_until, b.salon.timezone, 'EEEE d MMMM · HH:mm') }) : t('booking.approval.soon')}
      </Text>
    );
  }
  if (b.approval === 'timed_out' || b.approval === 'declined') {
    return <Text testID="my-booking-ended">{t(b.approval === 'declined' ? 'booking.approval.declinedHint' : 'booking.approval.timedOutHint')}</Text>;
  }
  return null;
}
