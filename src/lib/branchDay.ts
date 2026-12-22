/**
 * The branch's own day (Special Hours, 22 Dec 2026). A business day may end up to 6 AM the next morning, so "today" is
 * not always the calendar date. The database decides (business_day); it sends when each day starts from yesterday to 41
 * days ahead (branch_days), and this file only reads that list. With no list (nothing set for the branch), a business
 * day is the calendar day in the branch's time zone, as always.
 */
import { atBusinessTime, businessDate, monthKey, shiftBusinessDate, type BusinessDate, type MonthKey } from './dates';

/** What branch_days() answers. */
export interface BranchDays {
  today: BusinessDate;
  timezone: string;
  own: boolean;
  day_end_min: number;
  next: { from: BusinessDate; timezone: string; day_end_min: number } | null;
  days: { date: BusinessDate; starts_at: string }[] | null;
}

let starts: { date: BusinessDate; at: number }[] = [];

/** Set by the session for the branch on screen, before the screens draw; null for calendar days. */
export function setBranchDays(answer: Pick<BranchDays, 'days'> | null | undefined): void {
  starts = (answer?.days ?? []).map((d) => ({ date: d.date, at: Date.parse(d.starts_at) })).sort((a, b) => a.at - b.at);
}

/** The business day a moment belongs to. Outside the known days it is the calendar date. */
export function branchDay(at: Date | string | number, timeZone: string): BusinessDate {
  const ms = new Date(at).getTime();
  const last = starts.length - 1;
  // The last known start only closes the day before it.
  if (last < 1 || ms < starts[0]!.at || ms >= starts[last]!.at) return businessDate(new Date(ms), timeZone);
  let day = starts[0]!.date;
  for (const s of starts) {
    if (s.at > ms) break;
    day = s.date;
  }
  return day;
}

/** Today in this branch: at 1 AM on a night that ends at 4 AM it is still the day before. */
export function branchToday(timeZone: string, now: Date = new Date()): BusinessDate {
  return branchDay(now, timeZone);
}

export function branchMonth(timeZone: string, now: Date = new Date()): MonthKey {
  return monthKey(branchToday(timeZone, now));
}

/** When a business day starts. */
export function dayStart(date: BusinessDate, timeZone: string): Date {
  const known = starts.find((s) => s.date === date);
  return known ? new Date(known.at) : atBusinessTime(date, '00:00', timeZone);
}

/** The moments a business day covers: [start, end). */
export function branchDayBounds(date: BusinessDate, timeZone: string): { start: Date; end: Date } {
  return { start: dayStart(date, timeZone), end: dayStart(shiftBusinessDate(date, 1), timeZone) };
}
