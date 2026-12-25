/**
 * The service picker's list (Release 3.1, part C): the salon's services by category, in the categories' order, those
 * without a category (or in one that is archived) last under "Other Services", filtered by what is typed in the search
 * box (part of the service's or the category's name, ignoring case and accents).
 */
export interface PickService {
  id: string;
  name: string;
  price_minor: number;
  category_id: string | null;
  /** Release 6: for a pet, whose size can matter. */
  for_pets?: boolean;
}

export interface PickCategory {
  id: string;
  name: string;
}

/** What every list of services has; the rest of a service stays with it in its group. */
type Listed = Pick<PickService, 'id' | 'name' | 'category_id'>;

export interface PickGroup<T extends Listed = PickService> {
  key: string;
  /** Null: services without a category ("Other Services"). */
  name: string | null;
  services: T[];
}

export const OTHER = 'other';

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();

export function groupServices<T extends Listed>(
  services: readonly T[],
  categories: readonly PickCategory[],
  query: string,
): PickGroup<T>[] {
  const q = plain(query);
  const hit = (text: string) => q === '' || plain(text).includes(q);
  const groups: PickGroup<T>[] = categories
    .map((c) => ({
      key: c.id,
      name: c.name,
      services: services.filter((s) => s.category_id === c.id && (hit(s.name) || hit(c.name))),
    }))
    .filter((g) => g.services.length > 0);
  const known = new Set(categories.map((c) => c.id));
  const other = services.filter(
    (s) => (s.category_id === null || !known.has(s.category_id)) && hit(s.name),
  );
  if (other.length > 0) groups.push({ key: OTHER, name: null, services: other });
  return groups;
}
