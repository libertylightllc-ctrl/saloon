/** The add-ons of a service while the owner edits them (Release 7): from what is saved, checked, and back. Pure; tested. */
import type { AddOnGroupInput } from '@/features/catalog/api';
import type { AddOnGroup } from '@/features/catalog/addOns';
import type { Minor } from '@/lib/money';

export interface AddOnDraft {
  key: string;
  id?: string;
  name: string;
  price_minor: Minor | null;
  minutes: number | null;
}
export interface GroupDraft {
  key: string;
  id?: string;
  name: string;
  pick: 'one' | 'any';
  required: boolean;
  items: AddOnDraft[];
}

/** As save_service_options allows. */
export const MOST_GROUPS = 10;
export const MOST_ADD_ONS = 20;

export const draftsOf = (groups: readonly AddOnGroup[] | undefined): GroupDraft[] =>
  (groups ?? []).map((g) => ({ ...g, key: g.id, items: g.items.map((o) => ({ ...o, key: o.id, minutes: o.minutes || null })) }));

/** What is missing in a group: its name, a choice, or a choice's name; null when it can be saved. */
export type DraftProblem = 'group' | 'items' | 'item';
export function draftProblem(g: GroupDraft): DraftProblem | null {
  if (!g.name.trim()) return 'group';
  if (!g.items.length) return 'items';
  return g.items.some((o) => !o.name.trim()) ? 'item' : null;
}

/** An empty price or time is none. "Required" only means something when one is chosen. */
export const draftsInput = (groups: readonly GroupDraft[]): AddOnGroupInput[] =>
  groups.map((g) => ({
    ...(g.id ? { id: g.id } : {}),
    name: g.name.trim(),
    pick: g.pick,
    required: g.pick === 'one' && g.required,
    items: g.items.map((o) => ({ ...(o.id ? { id: o.id } : {}), name: o.name.trim(), price_minor: o.price_minor ?? 0, minutes: o.minutes ?? 0 })),
  }));
