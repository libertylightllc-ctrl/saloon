/** The hours a new salon starts from (owner, 25 Dec 2026): 9 AM to 9 PM on its open days, changed at setup or later. */
import type { WeekHours } from './api';
import { minutesPastMidnight, suggestedDayEnd, toRanges, type MinuteRange } from './time';

export const FIRST_HOURS: MinuteRange[] = [[540, 1260]];

/** What setup sends: the hours typed once, for every open day; hours past midnight also need a later end of the day. */
export function firstWeek(days: readonly number[], picked: readonly MinuteRange[]): { week_hours: WeekHours[]; day_end_min: number } | null {
  const hours = toRanges(picked);
  if (!hours) return null;
  return { week_hours: days.map((weekday) => ({ weekday, hours })), day_end_min: suggestedDayEnd(minutesPastMidnight(hours), 0) };
}
