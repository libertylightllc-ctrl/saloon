/**
 * Choices behind the words of the Packages and Memberships lists (Release 3.1, part B): how many of a long list to
 * show before "+2 more", and which delete sentence fits who holds it now.
 */
import type { PrepaidCount } from '../api';

/** Up to `max` names in full; a longer list shows `max - 1` and the count of the rest. */
export function shortList(names: readonly string[], max = 3): { list: string; more: number } {
  if (names.length <= max) return { list: names.join(' · '), more: 0 };
  const shown = names.slice(0, max - 1);
  return { list: shown.join(' · '), more: names.length - shown.length };
}

export type DeleteCase = { kind: 'never' } | { kind: 'soldNone' } | { kind: 'held'; count: number };

/** Never sold: deleted completely; sold but nobody holds it now: stops selling; held now: stops selling, with the count. */
export function deleteCase(count: PrepaidCount | undefined): DeleteCase {
  if (!count || count.sold <= 0) return { kind: 'never' };
  return count.active > 0 ? { kind: 'held', count: count.active } : { kind: 'soldNone' };
}
