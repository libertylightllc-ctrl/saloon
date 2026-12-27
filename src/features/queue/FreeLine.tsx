/** "Free from 11:00 to 11:40": the gap inside a visit when its person can take someone else (Release 7 A-2). */
import { useTranslation } from 'react-i18next';

import { useDates } from '@/lib/useDates';
import { Text } from '@/ui';

import type { Appointment } from './api';

const plus = (at: string, minutes: number) => new Date(Date.parse(at) + minutes * 60_000).toISOString();

export function FreeLine({ item, timeZone }: { item: Appointment; timeZone: string }) {
  const { t } = useTranslation();
  const dates = useDates();
  if (item.free_from_min === null || item.free_min === null || !item.scheduled_at) return null;
  const from = plus(item.scheduled_at, item.free_from_min);
  const say = (at: string) => dates.at(at, timeZone, 'HH:mm');
  return (
    <Text color="textSecondary" testID="visit-free-time">
      {t('freeTime.line', { from: say(from), to: say(plus(from, item.free_min)) })}
    </Text>
  );
}
