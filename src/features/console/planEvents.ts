import type { TFunction } from 'i18next';

/** The fields of a plan event (Console → Plans) that tell a repeated request. */
interface PlanEventLike {
  business_id: string;
  kind: string;
  months: number | null;
  created_at: string;
}

export type MergedPlanEvent<T> = T & { repeats: number; first_at: string };

/**
 * Console → Plans, newest first, with a request sent again folded into one row (final brief E3): the same salon asking
 * for the same months again before anything was paid or ended (Amber Trims asked twice, 26 seconds apart, before the
 * database refused a second request). The row is the latest one, with how many times it was sent and when first.
 * Nothing is removed from the records.
 */
export function mergeRepeatRequests<T extends PlanEventLike>(rows: T[]): MergedPlanEvent<T>[] {
  const out: MergedPlanEvent<T>[] = [];
  const waiting = new Map<string, MergedPlanEvent<T>>();
  for (const e of [...rows].reverse()) {
    // Paid, ended, declined or answered with free time (C4): a request after that is a new one.
    if (e.kind === 'activate' || e.kind === 'end' || e.kind === 'decline' || e.kind === 'offer') waiting.delete(e.business_id);
    const before = e.kind === 'request' ? waiting.get(e.business_id) : undefined;
    const row: MergedPlanEvent<T> =
      before && before.months === e.months ? { ...e, repeats: before.repeats + 1, first_at: before.first_at } : { ...e, repeats: 1, first_at: e.created_at };
    if (before && row.repeats > 1) out.splice(out.indexOf(before), 1);
    if (e.kind === 'request') waiting.set(e.business_id, row);
    out.push(row);
  }
  return out.reverse();
}

const ACCESS_NOTE = /^(pilot|extend|set_end|end_now|comp): (\w+)(?:, free until \d{4}-\d\d-\d\d)?$/;

/**
 * What an access change says beside its date: "set_end: paid, free until 2027-01-27" → "End date changed (paid)". Any other
 * note stays as written, without the date it ends with (the row shows it already).
 */
export function accessNote(note: string | null, t: TFunction): string | null {
  const m = note ? ACCESS_NOTE.exec(note) : null;
  if (!m) return note?.replace(/, free until \d{4}-\d\d-\d\d$/, '') || null;
  const what = t(`console.access.changed.${m[1]}` as 'console.access.changed.comp');
  const was = m[2] === 'paid' || m[2] === 'trial' ? t(`console.access.changed.${m[2]}`) : null;
  return was ? `${what} (${was})` : what;
}
