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

export interface PickGroup {
  key: string;
  /** Null: services without a category ("Other Services"). */
  name: string | null;
  services: PickService[];
}

export const OTHER = 'other';

const plain = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();

export function groupServices(
  services: readonly PickService[],
  categories: readonly PickCategory[],
  query: string,
): PickGroup[] {
  const q = plain(query);
  const hit = (text: string) => q === '' || plain(text).includes(q);
  const groups: PickGroup[] = categories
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
