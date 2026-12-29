import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Text } from '@/ui';

/** What a customer asks before they book: what it costs, and until when they can still change it, by this salon's own limit. */
export function GoodToKnow({ hours, startsAt }: { hours: number; startsAt: string | null }) {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  // A visit so soon that the limit has already passed: nothing is promised.
  const tooLate = startsAt !== null && new Date(startsAt).getTime() - now < hours * 60 * 60_000;
  return (
    <Text variant="small" color="textSecondary" testID="booking-good-to-know">
      {[t('booking.freeToBook'), tooLate ? null : hours > 0 ? t('booking.changeUntil', { count: hours }) : t('booking.changeUntilStart')].filter(Boolean).join(' ')}
    </Text>
  );
}
