/**
 * A home visit being booked by the salon: which services, prices and minutes apply, what the travel fee is, and what
 * still stops it. Pure; tested. The database checks all of it again (set_home_visit).
 */
import type { Service } from '@/features/catalog/api';
import { sum, type Minor } from '@/lib/money';

import { areaFor, distanceM, type AreaRule, type Pin } from './geo';

export type Place = 'salon' | 'home';

export const servicesAt = <S extends Pick<Service, 'place'>>(
  services: readonly S[],
  place: Place,
) => services.filter((s) => s.place === 'both' || s.place === place);

type Priced = Pick<
  Service,
  'price_minor' | 'duration_min' | 'home_price_minor' | 'home_duration_min'
>;
export const priceAt = (s: Priced, place: Place): Minor =>
  (place === 'home' ? s.home_price_minor : null) ?? s.price_minor;
export const minutesAt = (s: Priced, place: Place): number =>
  (place === 'home' ? s.home_duration_min : null) ?? s.duration_min ?? 0;

export interface HomeQuote {
  /** In a straight line from the salon; null without both pins. */
  distance: number | null;
  /** The area the pin is in; null outside them all, or without a pin. */
  area: string | null;
  /** The fee that will be charged; null: it has to be typed first. */
  fee: Minor | null;
  /** Worked out from the area, when there is one. */
  areaFee: Minor | null;
  /** The area's smallest order, when this one is below it. */
  below: Minor | null;
}

export function homeQuote({
  salon,
  areas,
  pin,
  prices,
  typed,
}: {
  salon: Pin | null;
  areas: readonly (AreaRule & { active: boolean })[];
  pin: Pin | null;
  prices: readonly Minor[];
  /** A fee typed by the front desk: it goes before the area's, and there is no smallest order then. */
  typed: Minor | null;
}): HomeQuote {
  const match =
    salon && pin
      ? areaFor(
          salon,
          areas.filter((a) => a.active),
          pin,
        )
      : null;
  const min = Number(match?.area.min_order_minor ?? 0);
  return {
    distance: match?.distance ?? (salon && pin ? distanceM(salon, pin) : null),
    area: match?.area.name ?? null,
    fee: typed ?? match?.fee ?? null,
    areaFee: match?.fee ?? null,
    below: typed === null && match && sum(prices) < min ? min : null,
  };
}
