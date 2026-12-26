/**
 * What a pet's visit costs and how long it takes (Release 6), as pet_price and pet_length work it out: the size's own
 * price and time (else the service's usual ones), plus the coat's extra; cleaning time on top.
 */
import { addOnsMinutes, addOnsPrice, type AddOn } from '@/features/catalog/addOns';
import type { Service } from '@/features/catalog/api';
import { servicesAt, type Place } from '@/features/home/homeBooking';
import type { PetPriceRows } from '@/features/services/petPrices';
import { sum, type Minor } from '@/lib/money';

import { bathMinutes } from './bathPart';
import { ANYONE, type Who } from './pair';
import type { Coat, Size } from './petRules';

interface Priced extends Pick<Service, 'price_minor' | 'duration_min' | 'buffer_min' | 'coat_extras'> {
  size_prices: PetPriceRows['size_prices'];
  /** Only read for a visit at home. */
  home_price_minor?: number | null;
  home_duration_min?: number | null;
  /** The bath's part of the time (Release 6B). */
  bath_time_bps?: number | null;
}

/** At home (Release 6B): the size's price there, else the size's at the salon, else the service's at home. */
export function petPrice(s: Priced, size: Size | null, coat: Coat | null, place: Place = 'salon'): { price: Minor; minutes: number } {
  const own = s.size_prices.find((r) => r.size === size);
  const extra = s.coat_extras.find((r) => r.coat === coat);
  const home = place === 'home';
  return {
    price: ((home ? own?.home_price_minor : null) ?? own?.price_minor ?? (home ? s.home_price_minor : null) ?? s.price_minor) + (extra?.extra_minor ?? 0),
    minutes:
      ((home ? own?.home_duration_min : null) ?? own?.duration_min ?? (home ? s.home_duration_min : null) ?? s.duration_min ?? 0) + (extra?.extra_min ?? 0),
  };
}

/**
 * One pet's visit with its add-ons (Release 7); `bath`: the bather's minutes when its services are shared (never at home:
 * one person goes there). An add-on's time is the groomer's.
 */
export function petVisit(services: readonly Priced[], size: Size | null, coat: Coat | null, place: Place = 'salon', addOns: readonly AddOn[] = []): { price: Minor; minutes: number; bath: number | null } {
  const each = services.map((s) => ({ ...petPrice(s, size, coat, place), buffer: s.buffer_min, bps: s.bath_time_bps ?? null }));
  return {
    price: sum(each.map((e) => e.price)) + addOnsPrice(addOns),
    minutes: Math.max(sum(each.map((e) => e.minutes + e.buffer)) + addOnsMinutes(addOns), 5),
    bath: place === 'home' ? null : bathMinutes(each),
  };
}

/** Services a groomer can pick for a pet, at the salon or at home. */
export const petServices = (all: readonly Service[], place: Place = 'salon'): Service[] =>
  servicesAt(all.filter((s) => s.for_pets && s.status === 'active'), place);

export type How = 'after' | 'together';

/** One pet of the visit being booked. */
export interface Draft {
  petId: string;
  size: Size | null;
  serviceIds: string[];
  addOnIds: string[];
  /** Who does this pet, when the pets are side by side. */
  who: Who;
}

/** One visit takes six pets at most. */
export const MOST_PETS = 6;

/** The visit with this pet chosen too: as it is when the pet already was, or six are. */
export const withPet = (all: Draft[], petId: string, size: Size | null): Draft[] =>
  all.length >= MOST_PETS || all.some((d) => d.petId === petId) ? all : [...all, { petId, size, serviceIds: [], addOnIds: [], who: ANYONE }];

/** Who does each pet: the same people for all when one follows the other, each their own when side by side. */
export const whoDoes = (drafts: readonly Draft[], how: How, all: Who): Who[] => drafts.map((d) => (how === 'together' && drafts.length > 1 ? d.who : all));

/** When each pet starts, in minutes after the visit's start. */
export const offsets = (lengths: readonly number[], how: How): number[] =>
  lengths.map((_, i) => (how === 'together' ? 0 : sum(lengths.slice(0, i))));
