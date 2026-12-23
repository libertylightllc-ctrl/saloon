/** Directions to a customer's home: plain links that open Google Maps or Apple Maps. */
import { addressText, type Address } from './address';

export interface Destination {
  lat: number | null;
  lng: number | null;
  address: Address | null;
}

/** The pin when there is one, else the address as typed; null when there is neither. */
export function destinationOf(to: Destination): string | null {
  if (to.lat !== null && to.lng !== null) return `${to.lat},${to.lng}`;
  return addressText(to.address) || null;
}

export function directionsUrl(app: 'google' | 'apple', to: Destination): string | null {
  const where = destinationOf(to);
  if (!where) return null;
  const place = encodeURIComponent(where);
  return app === 'google'
    ? `https://www.google.com/maps/dir/?api=1&destination=${place}`
    : `https://maps.apple.com/?daddr=${place}`;
}
