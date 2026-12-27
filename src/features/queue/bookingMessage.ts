/**
 * Release 1 (owner's brief, 15 Dec 2026): the booking message staff send on WhatsApp from the salon's own phone —
 * confirmed after booking, a reminder the day before, or the new time after a move. Since Special Hours (22 Dec 2026)
 * also: the salon's hours changed so this booking needs another time, and a cancelled booking. Pure; tested.
 *
 * In the customer's language when known (the online booking page's), otherwise the branch's receipt language. It has
 * the salon, the day and time in the salon's time zone, the services, the staff member, the address with a map link
 * and the customer's private link to change or cancel, then the owner's Reminder Note.
 *
 * Arabic and Urdu (owner, 15 Dec): the salon's own text (names, address, note) sits between invisible direction marks
 * so it reads the right way round; the two links never do. Each link is alone on its own line after its label, so
 * WhatsApp sees it whole and it opens when tapped.
 */
import type { TFunction } from 'i18next';

import { mapsUrl } from '@/features/booking/maps';
import { addressText, type Address } from '@/features/home/address';
import { clockPattern } from '@/lib/clock';
import { formatAt } from '@/lib/dates';
import { DEFAULT_LANGUAGE, isLanguage, isolateForRtl, type Language } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { NBSP, spacesPunctuation } from '@/lib/punctuation';

export type MessageKind = 'confirmed' | 'reminder' | 'changed' | 'hours' | 'cancelled' | 'ready' | 'declined';

/** What booking_message returns (migration 158). */
export interface BookingMessageContext {
  id: string;
  status: string;
  /** Release 7: 'waiting' while the salon has yet to confirm it; 'declined' when it did not. */
  approval?: string | null;
  /** The salon's booking page, to pick another time after a request it could not take. */
  booking_link?: string | null;
  scheduled_at: string;
  duration_min: number;
  /** The private link's token; null unless the visit is still booked. */
  token: string | null;
  customer_name: string | null;
  /** Null when there is none, or this login may not see it (phone_hidden). */
  phone: string | null;
  phone_hidden: boolean;
  /** The customer's language, when known. */
  language: string | null;
  staff_name: string | null;
  services: string[];
  business_name: string;
  branch_name: string;
  address: string | null;
  timezone: string;
  country_code: string | null;
  receipt_language: string | null;
  reminder_note: string | null;
  /** Why the booking no longer fits the salon's hours (closed, hours, break, staff); null when it does. */
  hours_problem?: string | null;
  /** A visit at the customer's home (Release 4): their address and the travel fee, instead of the salon's address. */
  home?: { address: Address; fee_minor: number } | null;
  /** Release 6: the pets it is for, the whole group's; null when it is for no pet. */
  pets?: { name: string; scheduled_at: string; staff_name: string | null; ready_at: string | null; picked_up_at: string | null; services: { name: string }[] }[] | null;
  /** Release 7: a group of guests, booked by this customer; null when it is not one. */
  guests?: { name: string; status: string; scheduled_at: string; staff_name: string | null; services: { name: string }[] }[] | null;
  /** Release 6B: the open report cards of those pets, each with its private link's token. */
  report_cards?: { id: string; pet_name: string; token: string }[] | null;
  last_sent: { kind: MessageKind; sent_at: string; sent_by: string | null } | null;
}

/** The customer's language if known, otherwise the receipt language, otherwise English. */
export function messageLanguage(ctx: Pick<BookingMessageContext, 'language' | 'receipt_language'>): Language {
  if (isLanguage(ctx.language)) return ctx.language;
  if (isLanguage(ctx.receipt_language)) return ctx.receipt_language;
  return DEFAULT_LANGUAGE;
}

/** saloqo.com/booking/<token>: the customer's own page to see, change or cancel. */
export const bookingLink = (website: string, token: string) => `${website}/booking/${token}`;
/** saloqo.com/report-card/<token>: a pet's report card, for the Pet Parent. */
export const reportCardLink = (website: string, token: string) => `${website}/report-card/${token}`;

/** The salon as the customer knows it: the business, and the branch when it has its own name. */
export function salonName(ctx: Pick<BookingMessageContext, 'business_name' | 'branch_name'>): string {
  return ctx.branch_name && ctx.branch_name !== ctx.business_name
    ? `${ctx.business_name} · ${ctx.branch_name}`
    : ctx.business_name;
}

/** The guests a message is about: those still coming; all of them once the whole group is cancelled. */
function guestsIn(ctx: BookingMessageContext) {
  const all = ctx.guests ?? [];
  const coming = all.filter((g) => g.status !== 'cancelled' && g.status !== 'no_show');
  return (coming.length ? coming : all).map((g) => ({ ...g, ready_at: null, picked_up_at: null }));
}

export function bookingMessageText(
  ctx: BookingMessageContext,
  kind: MessageKind,
  t: TFunction,
  language: Language,
  website: string,
): string {
  const own = (text: string) => isolateForRtl(text.trim(), language) as string;
  const colon = spacesPunctuation(language) ? `${NBSP}:` : ':';
  const line = (label: string, value: string) => `${label}${colon} ${value}`;
  const say = t as unknown as (key: string, values?: Record<string, string>) => string;
  const w = (key: string, values?: Record<string, string>) => say(`bookingMessage.text.${key}`, values);

  // Several pets or guests: the time the first one starts, and a person only when it is the same one for all.
  const pets = ctx.pets ?? guestsIn(ctx);
  const start = pets.map((p) => p.scheduled_at).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? ctx.scheduled_at;
  const staff = pets.some((p) => p.staff_name !== pets[0]!.staff_name) ? null : ctx.staff_name;
  const when = formatAt(start, ctx.timezone, clockPattern('EEEE d MMMM · HH:mm'), language);
  const salon = salonName(ctx);
  const details = [
    line(w('when'), when),
    ...pets.map((p) => own(p.services.length ? line(p.name, p.services.map((s) => s.name).join(', ')) : p.name)),
    ctx.services.length > 0 && pets.length === 0 ? line(w('services'), own(ctx.services.join(', '))) : null,
    staff ? line(w('with'), own(staff)) : null,
    ctx.home
      ? line(say('homeVisits.message.atHome'), own(addressText(ctx.home.address)))
      : ctx.address?.trim()
        ? line(w('address'), own(ctx.address))
        : null,
    ctx.home && ctx.home.fee_minor > 0
      ? line(say('homeVisits.travelFee'), formatMoney(ctx.home.fee_minor))
      : null,
  ];
  const name = (ctx.customer_name ?? '').trim();
  if (kind === 'ready') {
    const names = pets.filter((p) => p.ready_at && !p.picked_up_at).map((p) => p.name).join(', ');
    // Each report card's link alone on its own line, as every link.
    const cards = (ctx.report_cards ?? []).map((c) => `${w('reportCard', { pet: c.pet_name })}${colon}\n${reportCardLink(website, c.token)}`);
    return [name ? w('hello', { name }) : null, line(w('ready', { salon }), own(names)), ...cards, `${w('map')}${colon}\n${mapsUrl(ctx)}`, w('bye')].filter(Boolean).join('\n\n');
  }
  if (kind === 'cancelled') return [name ? w('hello', { name }) : null, w('cancelled', { salon }), details.filter(Boolean).join('\n')].filter(Boolean).join('\n\n');
  if (kind === 'declined') {
    const again = ctx.booking_link ? `${w('newTime')}${colon}\n${website}/b/${ctx.booking_link}` : null;
    return [name ? w('hello', { name }) : null, w('declined', { salon }), details.filter(Boolean).join('\n'), again].filter(Boolean).join('\n\n');
  }
  const blocks: (string | null)[] = [
    name ? w('hello', { name }) : null,
    w(kind, { salon }),
    details.filter(Boolean).join('\n'),
    // The links: each alone on the line after its label, never between direction marks.
    ctx.home ? null : `${w('map')}${colon}\n${mapsUrl(ctx)}`,
    ctx.token ? `${w(kind === 'hours' ? 'newTime' : 'link')}${colon}\n${bookingLink(website, ctx.token)}` : null,
    ctx.reminder_note?.trim() ? own(ctx.reminder_note) : null,
    w('bye'),
  ];
  return blocks.filter(Boolean).join('\n\n');
}

/** In a booking's details: a reminder when it is a day and a half away or less, or once a message went out; the
 *  confirmation before that. */
export function autoKind(ctx: Pick<BookingMessageContext, 'scheduled_at' | 'last_sent'>, now: Date): MessageKind {
  const hours = (new Date(ctx.scheduled_at).getTime() - now.getTime()) / 3_600_000;
  return hours <= 36 || ctx.last_sent ? 'reminder' : 'confirmed';
}

/** wa.me with the text filled in. */
export const whatsAppUrl = (to: string, text: string) => `https://wa.me/${to}?text=${encodeURIComponent(text)}`;

/** "Today · 3:56 PM" inside a sentence: "Sent today · 3:56 PM by Dina" (capitals rule: sentences keep normal capitals). */
export function inSentence(when: string, language: string): string {
  return when.charAt(0).toLocaleLowerCase(language) + when.slice(1);
}
