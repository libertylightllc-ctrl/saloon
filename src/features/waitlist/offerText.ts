/** "A time is free": the WhatsApp message of an offer from the waitlist, in the customer's language. Pure; tested. */
import type { TFunction } from 'i18next';

import { clockPattern } from '@/lib/clock';
import { formatAt } from '@/lib/dates';
import { isolateForRtl, type Language } from '@/lib/i18n';
import { NBSP, spacesPunctuation } from '@/lib/punctuation';

import type { Waiting } from './api';

export function offerText(
  w: Pick<Waiting, 'customer_name' | 'services' | 'options' | 'pets'>,
  at: string,
  salon: { name: string; timeZone: string; bookingLink: string | null },
  t: TFunction,
  language: Language,
): string {
  const own = (text: string) => isolateForRtl(text.trim(), language) as string;
  const colon = spacesPunctuation(language) ? `${NBSP}:` : ':';
  const say = t as unknown as (key: string, values?: Record<string, string>) => string;
  const pets = (w.pets ?? []).flatMap((p) => p.name ?? []);
  const what = [...pets, ...w.services, ...w.options].join(', ');
  return [
    say('bookingMessage.text.hello', { name: w.customer_name }),
    say('waitlist.message.free', { salon: salon.name }),
    [
      `${say('bookingMessage.text.when')}${colon} ${formatAt(at, salon.timeZone, clockPattern('EEEE d MMMM · HH:mm'), language)}`,
      what ? `${say('bookingMessage.text.services')}${colon} ${own(what)}` : null,
    ]
      .filter(Boolean)
      .join('\n'),
    say('waitlist.message.answer'),
    // The link alone on its own line, as every link.
    salon.bookingLink ? `${say('waitlist.message.book')}${colon}\n${salon.bookingLink}` : null,
  ]
    .filter(Boolean)
    .join('\n\n');
}
