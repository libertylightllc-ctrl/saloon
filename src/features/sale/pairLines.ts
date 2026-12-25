/**
 * A bather and a groomer on one bill (Release 6B): whose part of each pet service is whose, and who the tip is for, as
 * create_sale works it out. A service without a bath part, and anything at a customer's home, has one person. Pure; tested.
 */
import type { Service } from '@/features/catalog/api';
import type { SaleInput } from '@/features/sales/api';
import type { Minor } from '@/lib/money';

import type { BasketLine } from './basket';

/** The shared services of one pet on the bill. */
export interface PairGroup {
  key: string;
  pet: string | null;
  lines: { key: string; name: string; bps: number; usual: number }[];
  /** Null: one person does it all. */
  batherId: string | null;
  /** Null: nobody said who groomed. */
  groomerId: string | null;
  /** Nobody is named for the groom on the booking or for the sale: it is asked for this pet. */
  asks: boolean;
}

export interface PairContext {
  services: readonly Service[];
  /** The person chosen for the sale; for a groomer's or bather's own phone, themselves. */
  employeeId: string | null;
  /** Several pets' bookings on this bill: each keeps its own groomer. */
  together: boolean;
  /** The sale is on a groomer's or bather's own phone. */
  staff: boolean;
}

export function pairGroups(lines: readonly BasketLine[], c: PairContext): PairGroup[] {
  const groups = new Map<string, PairGroup>();
  for (const l of lines) {
    const usual = l.serviceId ? c.services.find((s) => s.id === l.serviceId)?.bath_price_bps : null;
    if (!l.pet || !usual || l.kind !== 'service') continue;
    const part = { key: l.key, name: l.name, bps: l.bathBps ?? usual, usual };
    const known = groups.get(l.pet.key);
    if (known) {
      known.lines.push(part);
      continue;
    }
    const booked = l.pet.groomerId ?? null;
    const own = c.staff || c.together ? booked : (c.employeeId ?? booked);
    groups.set(l.pet.key, {
      key: l.pet.key,
      pet: l.pet.name,
      lines: [part],
      batherId: l.batherId === undefined ? (l.pet.batherId ?? null) : l.batherId,
      groomerId: l.employeeId ?? own ?? (c.staff ? null : c.employeeId),
      asks: own === null && (c.staff || c.together),
    });
  }
  return [...groups.values()];
}

/** Two people did it: both are paid their part. The same person for both is one person. */
export const isPair = (g: PairGroup) => g.batherId !== null && g.groomerId !== null && g.batherId !== g.groomerId;
/** Someone bathed it and nobody said who groomed: asked before saving. */
export const groomerAsked = (groups: readonly PairGroup[]) => groups.some((g) => g.batherId !== null && g.groomerId === null);

/** Who the tip is for: one of the two, or both. Null: not chosen yet. */
export type TipChoice = { kind: 'person'; id: string } | { kind: 'split'; groomerId: string; batherId: string; batherMinor: Minor | null };

export interface TipPair {
  groomerId: string;
  batherId: string;
}

/** The different bather and groomer pairs on the bill. */
export function tipPairs(groups: readonly PairGroup[]): TipPair[] {
  const pairs = groups.filter(isPair).map((g) => ({ groomerId: g.groomerId!, batherId: g.batherId! }));
  return pairs.filter((p, i) => pairs.findIndex((x) => x.groomerId === p.groomerId && x.batherId === p.batherId) === i);
}

/** The bather's part when the tip is split and nobody typed it: half, rounded down. */
export const halfTip = (tip: Minor): Minor => Math.floor(tip / 2);

/** The choice still fits the people on the bill. */
const fits = (choice: TipChoice, pairs: readonly TipPair[]) =>
  choice.kind === 'person'
    ? pairs.some((p) => p.batherId === choice.id || p.groomerId === choice.id)
    : pairs.some((p) => p.batherId === choice.batherId && p.groomerId === choice.groomerId);

/** What is chosen, or whose it is when nobody said: on their own phone theirs, else the groomer's. */
export function tipChoice(chosen: TipChoice | null, pairs: readonly TipPair[], me: string | null): TipChoice | null {
  if (!pairs.length) return null;
  if (chosen && fits(chosen, pairs)) return chosen;
  return { kind: 'person', id: me ?? pairs[0]!.groomerId };
}

export const tipPartOk = (choice: TipChoice | null, tip: Minor) =>
  choice?.kind !== 'split' || (choice.batherMinor ?? halfTip(tip)) <= tip;

/** What create_sale is sent for the tip. */
export function tipInput(choice: TipChoice | null, tip: Minor): Pick<SaleInput, 'tip_employee_id' | 'tip_bather_id' | 'tip_bather_minor'> {
  if (!choice || tip <= 0) return {};
  if (choice.kind === 'person') return { tip_employee_id: choice.id };
  const part = choice.batherMinor ?? halfTip(tip);
  if (part <= 0) return { tip_employee_id: choice.groomerId };
  if (part >= tip) return { tip_employee_id: choice.batherId };
  return { tip_employee_id: choice.groomerId, tip_bather_id: choice.batherId, tip_bather_minor: part };
}
