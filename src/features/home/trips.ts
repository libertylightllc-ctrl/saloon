/**
 * One visit to a home for several pets (Release 6B): one card, one address, one fee. The visits of the same booking are one
 * trip; the step shown is the one of the pet that is least far. Pure; tested.
 */
import { sum, type Minor } from '@/lib/money';

import type { HomeVisit } from './api';

export interface HomeTrip {
  key: string;
  /** The visit its steps and its payment go through. */
  lead: HomeVisit;
  visits: HomeVisit[];
  startsAt: string;
  fee: Minor;
}

const place = (v: HomeVisit) =>
  v.status === 'booked' || v.status === 'waiting' ? 0 : v.status === 'in_progress' ? (v.done_at ? 2 : 1) : 3;

export function trips(visits: readonly HomeVisit[]): HomeTrip[] {
  const groups = new Map<string, HomeVisit[]>();
  for (const v of visits) {
    const key = v.group_id ?? v.id;
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  return [...groups].map(([key, all]) => {
    const inOrder = [...all].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
    return {
      key,
      visits: inOrder,
      lead: [...inOrder].sort((a, b) => place(a) - place(b))[0]!,
      startsAt: inOrder[0]!.scheduled_at,
      fee: sum(all.map((v) => Number(v.fee_minor))),
    };
  });
}

/** The other pets Done counts for: each still being groomed. */
export const alsoDone = (trip: HomeTrip): string[] =>
  trip.visits.filter((v) => v.id !== trip.lead.id && v.status === 'in_progress' && !v.done_at).map((v) => v.id);
