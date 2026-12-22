/** What a day's Special Hours, usual hours and breaks mean for one person or for the branch (pure, tested). */
import type { Break, HoursDay } from './api';
import type { MinuteRange } from './time';

export type DayBreak = Pick<Break, 'employee_id' | 'key' | 'name' | 'from_min' | 'to_min'>;

/** Closed all day by Special Hours. */
export const closedDay = (day: HoursDay | undefined): boolean => day?.special?.kind === 'closed';

/** The parts two lists of ranges share. */
export function overlap(a: readonly MinuteRange[], b: readonly MinuteRange[]): MinuteRange[] {
  return a
    .flatMap(([s, e]) => b.map(([from, to]): MinuteRange => [Math.max(s, from), Math.min(e, to)]))
    .filter(([s, e]) => s < e)
    .sort((x, y) => x[0] - y[0]);
}

/** The branch's breaks that day and this person's own; on a closed day or outside the hours there are none. */
export function breaksOf(day: HoursDay | undefined, employeeId: string | null): DayBreak[] {
  if (!day || closedDay(day)) return [];
  return day.breaks.filter(
    (b) =>
      (b.employee_id === null || b.employee_id === employeeId) &&
      (day.open === null || overlap(day.open, [[b.from_min, b.to_min]]).length > 0),
  );
}

/** The branch's break running at this minute, with when everyone is back (breaks that touch count as one). */
export function breakNow(day: HoursDay | undefined, minute: number): { now: DayBreak; until: number } | null {
  const all = breaksOf(day, null);
  const now = all.find((b) => b.from_min <= minute && minute < b.to_min);
  if (!now) return null;
  let until = now.to_min;
  for (const b of [...all].sort((x, y) => x.from_min - y.from_min)) if (b.from_min <= until && b.to_min > until) until = b.to_min;
  return { now, until };
}
