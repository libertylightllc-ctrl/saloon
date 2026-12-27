/**
 * Group Bookings (Release 7 A-2): what each guest is having and with whom, before it is booked. One person books; the
 * guests have only a first name. Pure; tested. guest_wants in the database checks it again.
 */
import { addOnsMinutes, addOnsPrice, chosenAddOns, type WithAddOns } from '@/features/catalog/addOns';
import type { Minor } from '@/lib/money';

/** Together: everyone starts at once. After: one after the other. */
export type GuestHow = 'together' | 'after';

export interface GuestDraft {
  key: string;
  name: string;
  serviceIds: string[];
  addOnIds: string[];
  /** Null: anyone. */
  employeeId: string | null;
}

/** The team books up to six guests, a customer up to four. */
export const TEAM_MOST = 6;
export const ONLINE_MOST = 4;

export const newGuest = (key: string, name = ''): GuestDraft => ({ key, name, serviceIds: [], addOnIds: [], employeeId: null });
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** Everyone has a name and something to have done. */
export const guestsReady = (guests: readonly GuestDraft[]) => guests.length > 1 && guests.every((g) => g.name.trim() !== '' && g.serviceIds.length > 0);

/** Someone picked for two guests who sit at the same time. */
export function samePerson(guests: readonly GuestDraft[], how: GuestHow): boolean {
  const picked = guests.flatMap((g) => g.employeeId ?? []);
  return how === 'together' && new Set(picked).size < picked.length;
}

type Offered = WithAddOns & { price_minor: Minor; duration_min: number | null; buffer_min?: number };

/** One guest's services at a list's prices, with their price and minutes. */
export function guestVisit<S extends Offered>(guest: GuestDraft, services: readonly S[]) {
  const its = services.filter((s) => guest.serviceIds.includes(s.id));
  const addOns = chosenAddOns(its, guest.addOnIds);
  return {
    its,
    addOns,
    price: its.reduce((n, s) => n + s.price_minor, 0) + addOnsPrice(addOns),
    minutes: its.reduce((n, s) => n + (s.duration_min ?? 0) + (s.buffer_min ?? 0), 0) + addOnsMinutes(addOns) || 30,
  };
}

/** What the database takes for a guest: only add-ons of the services still chosen. */
export const guestInput = (guest: GuestDraft, addOns: readonly { id: string }[]) => ({
  name: guest.name.trim(),
  service_ids: guest.serviceIds,
  ...(addOns.length ? { option_ids: addOns.map((o) => o.id) } : {}),
  employee_id: guest.employeeId,
});
export type GuestInput = ReturnType<typeof guestInput>;

/** How long the salon is busy with them: the longest one side by side, all of them in turn. */
export const groupMinutes = (minutes: readonly number[], how: GuestHow) => (how === 'together' ? Math.max(0, ...minutes) : minutes.reduce((n, m) => n + m, 0));

/** A visit booked as one of a group of guests; several pets of one owner are a group too, but not this one. */
export const isGuestVisit = (a: { group_id: string | null; pet_id: string | null; pet_size: string | null } | null | undefined) =>
  Boolean(a?.group_id && !a.pet_id && !a.pet_size);
