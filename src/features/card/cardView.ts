/**
 * What the member card shows (Release 3.1, part H 29–30), as pure choices so they are tested: the status word and
 * colour, the visits line, the stamp circles. The card is drawn in the salon's language (`t` is fixed to it).
 */
import type { TFunction } from 'i18next';
import type { Tone } from '@/theme';

import type { CardMembership, MemberState, PublicCard } from './types';

/** Owner's colours (H 30): green Active, amber Due Soon, orange Grace, red Paused; a travel pause is grey. */
export const MEMBER_TONE: Record<MemberState, Tone> = {
  active: 'success',
  due_soon: 'warning',
  grace: 'orange',
  paused: 'error',
  held: 'neutral',
  cancelled: 'neutral',
};

/** The status words on the badge. `date` formats a business date in the card's language. */
export function memberStateLabel(
  m: Pick<CardMembership, 'state' | 'held_until'>,
  t: TFunction,
  date: (d: string) => string,
): string {
  switch (m.state) {
    case 'active':
      return t('prepaid.common.statusActive');
    case 'due_soon':
      return t('status.due_soon');
    case 'grace':
      return t('prepaid.common.gracePeriod');
    case 'paused':
      return t('prepaid.common.paused');
    case 'held':
      return m.held_until
        ? t('prepaid.common.pausedUntil', { date: date(m.held_until) })
        : t('prepaid.common.paused');
    case 'cancelled':
      return t('status.cancelled');
  }
}

/** "3 / 4" for set visits, "Unlimited", or nothing (a discount membership has no visits). */
export function visitsValue(m: CardMembership, t: TFunction): string | null {
  if (m.state === 'cancelled') return null;
  if (m.benefit === 'unlimited') return t('prepaid.common.unlimited');
  if (m.benefit === 'visits' && m.visits_per_month != null)
    return `${m.visits_left ?? 0} / ${m.visits_per_month}`;
  return null;
}

/** Filled and empty stamp circles: never more filled than the card holds. */
export function stampCircles(have: number, needed: number): boolean[] {
  const n = Math.max(1, Math.min(needed, 20));
  return Array.from({ length: n }, (_, i) => i < Math.min(have, n));
}

/** The card's title: a membership card when she has one, a package card when a package is all she has, else loyalty. */
export const cardTitleKey = (c: Pick<PublicCard, 'kind'>) =>
  c.kind === 'membership'
    ? 'card.membershipCard'
    : c.kind === 'package'
      ? 'card.packageCard'
      : 'card.loyaltyCard';

/** The WhatsApp message with the card's link: what this customer's card shows, and only that. */
export function cardMessage(card: PublicCard, t: TFunction, name: string, link: string): string {
  const ms = card.memberships ?? [];
  const shows = [
    card.packages?.length ? 'card.wa.package' : null,
    ms.some((m) => m.benefit === 'visits' && !m.cancelled) ? 'card.wa.visits' : null,
    ms.some((m) => m.due_on) ? 'card.wa.payment' : null,
    card.stamps ? 'card.wa.stamps' : null,
    card.points ? 'card.wa.points' : null,
    card.gift_card_minor ? 'card.wa.gift' : null,
  ] as const;
  const lines = shows.flatMap((k) => (k ? [`• ${t(k)}`] : []));
  return [
    t('card.wa.hello', { name, salon: card.salon.name }),
    ...(lines.length ? ['', t('card.wa.shows'), ...lines] : []),
    '',
    t('card.wa.use'),
    t('card.wa.keep'),
    '',
    link,
  ].join('\n');
}

/** The private link (saloqo.com/card/<token>). */
export const cardLink = (website: string, token: string) =>
  `${website.replace(/\/$/, '')}/card/${token}`;
