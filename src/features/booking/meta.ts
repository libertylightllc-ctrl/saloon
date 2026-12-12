/**
 * A booking page's title and description (owner's fix list D1; website fixes of 12 Dec 2026, A2), the same in the app
 * and in the link preview the website sends (api/_lib/bookingPreview.ts): "Book at Al Barsha Gents, Dubai – Saloqo" and
 * "Book Beard trim, Haircut, Kids cut and more at Al Barsha Gents online. Free booking by Saloqo.". No app imports here:
 * the website's server function uses it too.
 */
export interface MetaSalon {
  business_name: string;
  branch_name: string;
  address: string | null;
}

type Translate = (key: string, values?: Record<string, unknown>) => string;

/**
 * Where the salon is: the town at the end of its address ("Shop 4, Al Barsha 1, Dubai" → "Dubai"; an address without
 * commas is the town), else the branch's name when it differs from the salon's. Null when neither says more.
 */
export function bookingPlace(salon: MetaSalon): string | null {
  const town = salon.address?.split(',').map((part) => part.trim()).filter(Boolean).pop();
  if (town && town.length <= 40 && town !== salon.business_name) return town;
  return salon.branch_name && salon.branch_name !== salon.business_name ? salon.branch_name : null;
}

/** The first services by name, as many of the first three as fit in about 60 characters (at least one). */
export function serviceNames(services: readonly { name?: unknown }[], separator: string): { names: string; more: boolean } {
  const all = services.map((s) => (typeof s.name === 'string' ? s.name.trim() : '')).filter(Boolean);
  const picked: string[] = [];
  for (const name of all.slice(0, 3)) {
    if (picked.length && [...picked, name].join(separator).length > 60) break;
    picked.push(name);
  }
  return { names: picked.join(separator), more: all.length > picked.length };
}

export function bookingMeta(
  salon: MetaSalon,
  services: readonly { name?: unknown }[],
  t: Translate,
): { title: string; description: string } {
  const where = bookingPlace(salon);
  const { names, more } = serviceNames(services, t('meta.booking.listSeparator'));
  return {
    title: where
      ? t('meta.booking.titleWhere', { salon: salon.business_name, where })
      : t('meta.booking.title', { salon: salon.business_name }),
    description: names
      ? t(more ? 'meta.booking.namedMore' : 'meta.booking.named', { services: names, salon: salon.business_name })
      : services.length > 0
        ? t('meta.booking.services', { count: services.length })
        : t('meta.booking.description', { salon: salon.business_name }),
  };
}
