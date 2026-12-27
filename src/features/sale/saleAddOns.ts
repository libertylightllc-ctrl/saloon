/**
 * Add-Ons and Price By Person at checkout (Release 7), worked out as create_sale works them out: each add-on is a line of
 * its own after the lines sent, with its service's tax and person, at the booked price when it was booked; a service costs
 * what the person chosen charges. Without either, nothing here changes a basket. Pure; tested in saleAddOns.test.ts.
 */
import { chosenAddOns, toggleAddOn, type AddOn } from '@/features/catalog/addOns';
import type { Service } from '@/features/catalog/api';
import { withPerson } from '@/features/catalog/staffPrices';
import type { Appointment } from '@/features/queue/api';
import { addOnsOf } from '@/features/queue/visitServices';

import type { BasketLine } from './basket';

export type SaleAddOn = Pick<AddOn, 'id' | 'name' | 'price_minor'>;

/** What was booked with a service: at the price booked. */
export const bookedAddOns = (visit: Pick<Appointment, 'appointment_services' | 'appointment_options'>, serviceId: string | null): { addOns?: SaleAddOn[] } => {
  const own = addOnsOf(visit, serviceId).map((o) => ({ id: o.option_id, name: o.name_snapshot, price_minor: o.price_minor }));
  return own.length ? { addOns: own } : {};
};

/** The add-ons' own lines, in the order the server adds them. Never sent: the server makes them from `option_ids`. */
export const addOnLines = (lines: readonly BasketLine[]): BasketLine[] =>
  lines.flatMap((l) =>
    (l.addOns ?? []).map((o) => ({
      key: `${l.key}+${o.id}`,
      kind: 'custom' as const,
      optionOf: l.key,
      ...(l.serviceId ? { serviceId: l.serviceId } : {}),
      name: o.name,
      unitPriceMinor: o.price_minor,
      qty: l.qty,
      ...(l.pet ? { pet: l.pet } : {}),
    })),
  );

type Listed = Pick<Service, 'id' | 'name' | 'options'>;

/** A line with an add-on on or off. One that was booked keeps its price; an add-on no longer offered stays until taken off. */
export function withAddOn(line: BasketLine, service: Listed, id: string): BasketLine {
  const had = line.addOns ?? [];
  const picked = toggleAddOn([service], had.map((o) => o.id), id);
  const offered = chosenAddOns([service], picked);
  const gone = had.filter((o) => picked.includes(o.id) && !offered.some((x) => x.id === o.id));
  const next = [...offered.map((o) => had.find((h) => h.id === o.id) ?? { id: o.id, name: o.name, price_minor: o.price_minor }), ...gone];
  const { addOns: _, ...rest } = line;
  return next.length ? { ...rest, addOns: next } : rest;
}

/**
 * The basket as it is charged: a service that is not from the booking and has no price typed costs what the chosen person
 * charges (never for pets or at a home visit); the add-ons in the salon's order, as the server's.
 */
export function saleLines(lines: readonly BasketLine[], services: readonly Service[], person: string | null, usual: boolean): BasketLine[] {
  return lines.map((l) => {
    if (l.kind !== 'service') return l;
    const service = services.find((s) => s.id === l.serviceId);
    if (!service) return l;
    const own = service.staff_prices?.length && !usual && (!l.pet || l.pet.guest) && !l.booked && !l.priceChanged ? withPerson(service, l.pet?.groomerId ?? person).price_minor : l.unitPriceMinor;
    const at = (id: string) => {
      const i = (service.options ?? []).flatMap((g) => g.items).findIndex((o) => o.id === id);
      return i < 0 ? Infinity : i;
    };
    const several = (l.addOns?.length ?? 0) > 1;
    if (own === l.unitPriceMinor && !several) return l;
    return { ...l, unitPriceMinor: own, ...(several ? { addOns: [...l.addOns!].sort((a, b) => (at(a.id) === at(b.id) ? 0 : at(a.id) - at(b.id))) } : {}) };
  });
}
