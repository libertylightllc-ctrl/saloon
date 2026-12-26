/**
 * Price By Person (Release 7 A-1): someone's own price and time for a service; empty is the usual one. Not at the
 * customer's home and not for pets. Pure; tested. service_quote in the database says the same.
 */
import type { Minor } from '@/lib/money';

export interface StaffPrice {
  employee_id: string;
  price_minor: Minor | null;
  duration_min: number | null;
}
type Priced = { price_minor: Minor; duration_min: number | null; staff_prices?: readonly StaffPrice[] };

/** The service as this person does it; with nobody chosen, the usual price and time. */
export function withPerson<S extends Priced>(service: S, employeeId: string | null): S {
  const own = employeeId ? service.staff_prices?.find((p) => p.employee_id === employeeId) : undefined;
  return own ? { ...service, price_minor: own.price_minor ?? service.price_minor, duration_min: own.duration_min ?? service.duration_min } : service;
}

/** The lowest price when people have different ones ("From AED 50"); null when it is the same with everyone. */
export function priceFrom(service: Priced): Minor | null {
  const own = (service.staff_prices ?? []).flatMap((p) => (p.price_minor === null ? [] : [p.price_minor]));
  if (own.every((p) => p === service.price_minor)) return null;
  return Math.min(service.price_minor, ...own);
}
