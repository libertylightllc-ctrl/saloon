/**
 * A gift card's own page (saloqo.com/gift/<token>) and the message that sends it: pure, so they are tested. Whoever has
 * the link sees the code, so staff send it themselves; the app never sends it alone.
 */
import type { TFunction } from 'i18next';
import type { Tone } from '@/theme';

/** What public_gift_card (migration 189) returns; fields without a value are left out. */
export interface PublicGiftCard {
  salon: { name: string; branch_name?: string; logo_path?: string; phone?: string };
  language?: string;
  currency: string;
  code?: string;
  initial_minor: number;
  left_minor: number;
  state: 'active' | 'used_up' | 'expired' | 'cancelled';
  sold_on?: string;
  expires_on?: string;
  from?: string;
  to?: string;
  message?: string;
}

/** Null: an unknown link. gone: a link replaced by New Code And Link. */
export type GiftCardAnswer = PublicGiftCard | { gone: true } | null;

export const giftCardOf = (a: GiftCardAnswer | undefined): PublicGiftCard | null =>
  a && !('gone' in a) ? a : null;

export const GIFT_TONE: Record<PublicGiftCard['state'], Tone> = {
  active: 'success',
  used_up: 'neutral',
  expired: 'error',
  cancelled: 'neutral',
};

export const giftStateKey = (state: PublicGiftCard['state']) =>
  (
    ({
      active: 'prepaid.common.statusActive',
      used_up: 'giftCards.page.usedUp',
      expired: 'status.expired',
      cancelled: 'status.cancelled',
    }) as const
  )[state];

export const giftLink = (website: string, token: string) =>
  `${website.replace(/\/$/, '')}/gift/${token}`;

/** The WhatsApp message: named when both names are on the card, otherwise plain. */
export function giftMessage(
  t: TFunction,
  g: {
    salon: string;
    amount: string;
    from?: string | null;
    to?: string | null;
    message?: string | null;
  },
  link: string,
): string {
  const { salon, amount, from, to } = g;
  return [
    from && to
      ? t('giftCards.wa.named', { salon, amount, from, to })
      : t('giftCards.wa.plain', { salon, amount }),
    ...(g.message ? [`"${g.message}"`] : []),
    '',
    t('giftCards.wa.open'),
    link,
  ].join('\n');
}
