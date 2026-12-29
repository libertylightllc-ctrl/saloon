import { useTranslation } from 'react-i18next';

import { zoneCity } from '@/lib/zoneNames';
import { Text } from '@/ui';

import { otherClock } from './salonClock';

/** "Salon time (Doha)" beside a time, only when the customer's phone is in another time zone (owner, 28 Dec 2026). */
export function SalonTime({ timeZone, at }: { timeZone: string; at?: string | null }) {
  const { t } = useTranslation();
  if (!otherClock(timeZone, at ? new Date(at) : new Date())) return null;
  // The list of time zones calls Qatar's by the country; the owner asked for its city here.
  const city = timeZone === 'Asia/Qatar' ? t('booking.doha') : zoneCity(timeZone, t);
  return (
    <Text variant="small" color="textSecondary" testID="salon-time">
      {t('booking.salonTime', { city })}
    </Text>
  );
}
