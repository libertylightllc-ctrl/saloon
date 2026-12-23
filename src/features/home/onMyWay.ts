/** The ready WhatsApp message of On My Way, in the customer's language. Pure; tested. */
import type { TFunction } from 'i18next';

import { clockPattern } from '@/lib/clock';
import { formatAt } from '@/lib/dates';
import { isolateForRtl, type Language } from '@/lib/i18n';

export function onMyWayText(
  visit: {
    customer: string | null;
    staff: string | null;
    salon: string;
    scheduledAt: string;
    timeZone: string;
  },
  t: TFunction,
  language: Language,
): string {
  const own = (text: string) => isolateForRtl(text.trim(), language) as string;
  const say = t as unknown as (key: string, values?: Record<string, string>) => string;
  const time = formatAt(visit.scheduledAt, visit.timeZone, clockPattern('HH:mm'), language);
  const salon = own(visit.salon);
  return [
    visit.customer?.trim()
      ? say('bookingMessage.text.hello', { name: visit.customer.trim() })
      : null,
    visit.staff?.trim()
      ? say('homeVisits.message.onMyWay', { name: own(visit.staff), salon, time })
      : say('homeVisits.message.onMyWayTeam', { salon, time }),
    say('bookingMessage.text.bye'),
  ]
    .filter(Boolean)
    .join('\n\n');
}
