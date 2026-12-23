/**
 * What a package or a membership sold is taxed on (Release 3, as create_sale): its price split over its services by
 * their normal prices (× sessions for a package); a % off membership for every service is one part, the salon's
 * usual kind of service.
 */
import type { Service } from '@/features/catalog/api';
import type { Package } from '@/features/prepaid/api';

import { sortParts, type TaxPart } from './benefitLines';

export function packageParts(pkg: Pick<Package, 'items'>, services: readonly Service[]): TaxPart[] {
  return sortParts(
    pkg.items.map((i) => {
      const s = services.find((x) => x.id === i.service_id);
      return { serviceId: i.service_id, name: s?.name ?? '', weight: Number(s?.price_minor ?? 0) * i.sessions, sessions: i.sessions, category: null, ...(i.sizes ? { sizes: i.sizes } : {}) };
    }),
  );
}

export function membershipParts(m: { all_services: boolean; service_ids: string[] }, services: readonly Service[]): TaxPart[] {
  const covered = services.filter((s) => m.service_ids.includes(s.id));
  if (m.all_services || covered.length === 0) return [{ serviceId: null, name: '', weight: 1, category: null }];
  return sortParts(covered.map((s) => ({ serviceId: s.id, name: s.name, weight: Number(s.price_minor), category: null })));
}
