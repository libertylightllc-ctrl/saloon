/** Google Maps finds the salon by its name and address (no map pin is stored yet). Pure, for the booking pages and
 *  the booking messages sent on WhatsApp. */
export interface MapsPlace {
  business_name: string;
  branch_name: string;
  address: string | null;
}

export function mapsUrl(salon: MapsPlace): string {
  const query = [salon.business_name, salon.branch_name !== salon.business_name ? salon.branch_name : null, salon.address]
    .filter(Boolean)
    .join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
