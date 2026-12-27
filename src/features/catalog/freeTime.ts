/**
 * Free Time Inside A Service (Release 7 A-2): work 30, free 40, work 20. In the free time the same person can take
 * someone else; the room stays taken. Pure; tested. visit_free in the database says the same.
 */
import type { AddOnGroup } from './addOns';

export interface FreeTime {
  /** Minutes of work before it, and its own minutes. */
  after: number;
  free: number;
}
export interface WithFreeTime {
  id: string;
  name: string;
  duration_min: number | null;
  free_after_min?: number | null;
  free_min?: number | null;
  options?: AddOnGroup[];
}

/** What a service's form holds: both numbers, or neither. */
export interface FreeTimeDraft {
  after: number | null;
  free: number | null;
  online: boolean;
}
export type FreeTimeProblem = 'needTime' | 'both' | 'tooLong';

export const freeDraftOf = (s: { free_after_min: number | null; free_min: number | null; free_online: boolean } | undefined): FreeTimeDraft => ({
  after: s?.free_after_min ?? null,
  free: s?.free_min ?? null,
  online: s?.free_online ?? true,
});

/** Why it cannot be saved with a service of this many minutes; null when it can. */
export function freeProblem(draft: FreeTimeDraft, minutes: number): FreeTimeProblem | null {
  if (draft.after === null && draft.free === null) return null;
  if (draft.after === null || draft.free === null) return 'both';
  if (!minutes) return 'needTime';
  return draft.after + draft.free < minutes ? null : 'tooLong';
}

/**
 * The free time of a visit with these services: the longest one, since one person has one free time a visit. That service
 * comes first, after its own add-ons; the others follow. Null when none has any.
 */
export function freeTimeOf(services: readonly WithFreeTime[], picked: readonly string[] = []): FreeTime | null {
  const [first] = services
    .filter((s) => s.free_min && s.free_after_min && s.free_after_min + s.free_min < (s.duration_min ?? 0))
    .sort((a, b) => b.free_min! - a.free_min! || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  if (!first) return null;
  const own = (first.options ?? []).flatMap((g) => g.items.filter((o) => picked.includes(o.id)));
  return { after: first.free_after_min! + own.reduce((n, o) => n + o.minutes, 0), free: first.free_min! };
}
