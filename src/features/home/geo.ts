/**
 * Distances, areas and travel fees for the salon's own screens: the same sums as the database (migration 193), which
 * always has the last word. Distances are in a straight line.
 */
import { multiply, type Minor } from '@/lib/money';

export interface Pin {
  lat: number;
  lng: number;
}
export type FeeKind = 'fixed' | 'per_km' | 'per_mile';

/** An area as the database and the booking page give it. */
export interface AreaShape {
  shape: string;
  radius_m: number | null;
  /** The corners of a drawn shape: [lat, lng]. */
  points: [number, number][] | null;
}
export interface AreaRule extends AreaShape {
  name: string;
  fee_kind: string;
  fee_minor: Minor;
  min_order_minor: Minor;
}

const EARTH_M = 6_371_000;
export const METRES_IN_MILE = 1609.344;
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Metres between two pins. */
export function distanceM(a: Pin, b: Pin): number {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * EARTH_M * Math.asin(Math.sqrt(Math.min(1, h))));
}

/** Tenths of a km or a mile: distances are shown, and charged, to one decimal. */
const tenths = (metres: number, unit: number) => Math.round((metres * 10) / unit);

/** The travel fee for a distance: the same rounding as travel_fee_for. */
export function feeFor(kind: string, fee: Minor, metres: number): Minor {
  if (kind === 'fixed') return fee;
  const n = tenths(metres, kind === 'per_mile' ? METRES_IN_MILE : 1000);
  return multiply(fee, `${Math.floor(n / 10)}.${n % 10}`);
}

/** Countries that measure roads in miles. */
export const usesMiles = (country: string) => country === 'US' || country === 'GB';

/** "6.0" and the unit it is in. */
export function shownDistance(metres: number, miles: boolean): { n: string; unit: 'km' | 'miles' } {
  const n = tenths(metres, miles ? METRES_IN_MILE : 1000);
  return { n: `${Math.floor(n / 10)}.${n % 10}`, unit: miles ? 'miles' : 'km' };
}

/** A pin inside a drawn shape; its edge counts as inside. */
export function insideShape(points: readonly (readonly [number, number])[], pin: Pin): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [y1, x1] = points[i]!;
    const [y2, x2] = points[j]!;
    const cross = (pin.lng - x1) * (y2 - y1) - (pin.lat - y1) * (x2 - x1);
    if (
      Math.abs(cross) < 1e-12 &&
      pin.lng >= Math.min(x1, x2) &&
      pin.lng <= Math.max(x1, x2) &&
      pin.lat >= Math.min(y1, y2) &&
      pin.lat <= Math.max(y1, y2)
    )
      return true;
    if (y1 > pin.lat !== y2 > pin.lat && pin.lng < ((x2 - x1) * (pin.lat - y1)) / (y2 - y1) + x1)
      inside = !inside;
  }
  return inside;
}

export interface AreaMatch<A> {
  area: A;
  distance: number;
  fee: Minor;
}

/** The area a pin falls in; in two at once, the one with the lower fee. `areas` in the order they were made. */
export function areaFor<A extends AreaRule>(
  salon: Pin,
  areas: readonly A[],
  pin: Pin,
): AreaMatch<A> | null {
  const distance = distanceM(salon, pin);
  let best: AreaMatch<A> | null = null;
  for (const area of areas) {
    const inside =
      area.shape === 'radius'
        ? distance <= (area.radius_m ?? 0)
        : insideShape(area.points ?? [], pin);
    if (!inside) continue;
    const fee = feeFor(area.fee_kind, area.fee_minor, distance);
    if (
      !best ||
      fee < best.fee ||
      (fee === best.fee && area.min_order_minor < best.area.min_order_minor)
    )
      best = { area, distance, fee };
  }
  return best;
}

/** A pin kept to six decimals (about 10 cm), as the database keeps it. */
export const roundPin = (pin: Pin): Pin => ({
  lat: Math.round(pin.lat * 1e6) / 1e6,
  lng: Math.round(pin.lng * 1e6) / 1e6,
});

/** The corners of a circle around a pin, to draw it on the map: [lng, lat], closed. */
export function circlePoints(center: Pin, radiusM: number, steps = 64): [number, number][] {
  const dLat = (radiusM / EARTH_M) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos(rad(center.lat)), 0.01);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (2 * Math.PI * (i % steps)) / steps;
    return [center.lng + dLng * Math.cos(angle), center.lat + dLat * Math.sin(angle)];
  });
}
