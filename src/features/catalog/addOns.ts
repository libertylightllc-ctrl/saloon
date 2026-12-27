/**
 * Add-Ons (Release 7 A-1): the extras of a service, in groups ("Hair Length": choose one; "Extras": any), each with a
 * price and minutes. The same choosing everywhere: the booking page, a pet, the salon's own booking and checkout. What is
 * chosen is a list of add-on ids; each add-on belongs to one service. Pure; tested. The database checks it again.
 */
import type { Minor } from '@/lib/money';

export interface AddOn {
  id: string;
  name: string;
  price_minor: Minor;
  minutes: number;
}
export interface AddOnGroup {
  id: string;
  name: string;
  /** one: choosing another one replaces it. */
  pick: 'one' | 'any';
  /** The booking page asks for it before it shows the times. */
  required: boolean;
  items: AddOn[];
}
export interface WithAddOns {
  id: string;
  name: string;
  options?: AddOnGroup[];
}

const groupsOf = (services: readonly WithAddOns[]) => services.flatMap((s) => s.options ?? []);

/** A tap on an add-on: on, off, or in place of the other one of its group. */
export function toggleAddOn(services: readonly WithAddOns[], picked: readonly string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((x) => x !== id);
  const group = groupsOf(services).find((g) => g.items.some((o) => o.id === id));
  const others = group?.pick === 'one' ? group.items.map((o) => o.id) : [];
  return [...picked.filter((x) => !others.includes(x)), id];
}

/** The chosen add-ons of these services, in the salon's order; those of a service taken off no longer count. */
export const chosenAddOns = (services: readonly WithAddOns[], picked: readonly string[]): AddOn[] =>
  groupsOf(services).flatMap((g) => g.items.filter((o) => picked.includes(o.id)));

export const chosenIds = (services: readonly WithAddOns[], picked: readonly string[]) => chosenAddOns(services, picked).map((o) => o.id);

/** The first group that must be answered and is not. */
export const unanswered = (services: readonly WithAddOns[], picked: readonly string[]): AddOnGroup | null =>
  groupsOf(services).find((g) => g.required && g.items.length > 0 && !g.items.some((o) => picked.includes(o.id))) ?? null;

export const hasAddOns = (services: readonly WithAddOns[]) => services.some((s) => (s.options ?? []).some((g) => g.items.length > 0));

/** What the add-ons add to the price and to the time. */
export const addOnsPrice = (list: readonly Pick<AddOn, 'price_minor'>[]): Minor => list.reduce((n, o) => n + o.price_minor, 0);
export const addOnsMinutes = (list: readonly Pick<AddOn, 'minutes'>[]): number => list.reduce((n, o) => n + o.minutes, 0);

/** The groups as the catalogue reads them: switched-off add-ons and empty groups left out, in the salon's order. */
export function groupsOnOffer(
  rows: readonly {
    id: string;
    name: string;
    pick: string;
    required: boolean;
    sort: number;
    items: readonly (AddOn & { active: boolean; sort: number })[];
  }[],
): AddOnGroup[] {
  return [...rows]
    .sort((a, b) => a.sort - b.sort)
    .map((g) => ({
      id: g.id,
      name: g.name,
      pick: g.pick === 'one' ? ('one' as const) : ('any' as const),
      required: g.required,
      items: [...g.items]
        .filter((o) => o.active)
        .sort((a, b) => a.sort - b.sort)
        .map(({ id, name, price_minor, minutes }) => ({ id, name, price_minor, minutes })),
    }))
    .filter((g) => g.items.length > 0);
}

/** "Haircut (Long Hair, Wash)": a booked service with its add-ons in one line. */
export const withAddOnNames = (service: string, options: readonly { name: string }[] | undefined) =>
  options?.length ? `${service} (${options.map((o) => o.name).join(', ')})` : service;

/** Kept left to right inside Arabic and Urdu, where "+30" would read "30+" and mix with the words beside it. */
export const inOrder = (text: string) => `\u2066${text}\u2069`;
