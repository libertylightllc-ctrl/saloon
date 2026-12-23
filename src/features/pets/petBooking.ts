/**
 * What a pet's visit costs and how long it takes (Release 6), as pet_price and pet_length work it out: the size's own
 * price and time (else the service's usual ones), plus the coat's extra; cleaning time on top.
 */
import type { Service } from '@/features/catalog/api';
import { sum, type Minor } from '@/lib/money';

import type { Coat, Size } from './petRules';

type Priced = Pick<Service, 'price_minor' | 'duration_min' | 'buffer_min' | 'size_prices' | 'coat_extras'>;

export function petPrice(s: Priced, size: Size | null, coat: Coat | null): { price: Minor; minutes: number } {
  const own = s.size_prices.find((r) => r.size === size);
  const extra = s.coat_extras.find((r) => r.coat === coat);
  return {
    price: (own?.price_minor ?? s.price_minor) + (extra?.extra_minor ?? 0),
    minutes: (own?.duration_min ?? s.duration_min ?? 0) + (extra?.extra_min ?? 0),
  };
}

export function petVisit(services: readonly Priced[], size: Size | null, coat: Coat | null): { price: Minor; minutes: number } {
  const each = services.map((s) => ({ ...petPrice(s, size, coat), buffer: s.buffer_min }));
  return { price: sum(each.map((e) => e.price)), minutes: Math.max(sum(each.map((e) => e.minutes + e.buffer)), 5) };
}

/** Services a groomer can pick for a pet at the salon. */
export const petServices = (all: readonly Service[]): Service[] =>
  all.filter((s) => s.for_pets && s.status === 'active' && s.place !== 'home');

export type How = 'after' | 'together';

/** One pet of the visit being booked. */
export interface Draft {
  petId: string;
  size: Size | null;
  serviceIds: string[];
  employeeId: string | null;
}

/** Who does each pet: one groomer for all when one follows the other, each their own when side by side. */
export const groomers = (drafts: readonly Draft[], how: How, one: string | null): (string | null)[] =>
  drafts.map((d) => (how === 'together' && drafts.length > 1 ? d.employeeId : one));
