/**
 * Times of Special Hours, breaks and usual hours. A time is kept as minutes after the first midnight of its business
 * day, so a night from 8 PM to 2 AM is [1200, 1560]. People pick clock times; an end at or before its start is after
 * midnight.
 */
import { clockText } from '@/lib/clock';

export type MinuteRange = [number, number];

export const DAY_MINUTES = 1440;
/** A business day ends at 6 AM at the latest. */
export const LAST_MINUTE = DAY_MINUTES + 360;
/** Offered for hours past midnight, so the last visit and the cash count fit before the day ends. */
const USUAL_NIGHT_END = 240;

export const clockOf = (minute: number): string => {
  const m = ((minute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** "8:00 PM", in the person's clock and language. */
export const minuteText = (minute: number, language?: string): string => clockText(clockOf(minute), language);

/**
 * "8:00 PM – 2:00 AM", never split over two lines (no-break spaces, and a word joiner after the dash). In Urdu, and in
 * Arabic on a 24-hour clock, the pair has no Arabic letter: it then stays left to right as one piece, alone or inside a
 * sentence, as src/ui/textDirection.ts does for a line of times. Arabic "8:00 م – 2:00 ص" runs right to left.
 */
export const rangeText = ([from, to]: MinuteRange, language?: string): string => {
  const text = `${minuteText(from, language)} –\u2060 ${minuteText(to, language)}`.replace(/ /g, '\u00a0');
  const rtl = ['ar', 'ur'].includes(language?.split('-')[0] ?? '');
  return rtl && !/[\u0600-\u06ff]/.test(text) ? `\u2066${text}\u2069` : text;
};

/** Several ranges, first to last, with the language's own comma. */
export const rangesText = (ranges: readonly MinuteRange[], language?: string): string =>
  ranges.map((r) => rangeText(r, language)).join(language === 'ar' || language === 'ur' ? '، ' : ', ');

/**
 * Clock times as picked, in order, to minutes of the business day: each time comes after the one before it, over
 * midnight when it has to. Null when the hours do not fit in one business day (more than 24 hours, or past 6 AM).
 */
export function toRanges(picked: readonly MinuteRange[]): MinuteRange[] | null {
  const out: MinuteRange[] = [];
  let last = -1;
  for (const [from, to] of picked) {
    let start = from % DAY_MINUTES;
    if (start <= last) start += DAY_MINUTES;
    if (start <= last) return null;
    let end = to % DAY_MINUTES;
    while (end <= start) end += DAY_MINUTES;
    if (end > LAST_MINUTE || end - start > DAY_MINUTES) return null;
    out.push([start, end]);
    last = end;
  }
  return out.length > 0 ? out : null;
}

/** How long after midnight a day with these hours must last. */
export const minutesPastMidnight = (...lists: (readonly MinuteRange[] | null | undefined)[]): number =>
  Math.max(0, ...lists.flatMap((l) => (l ?? []).map(([, to]) => to - DAY_MINUTES)));

/** The "Day Ends At" to offer for these hours: 0 when the branch's own day already lasts long enough, else 4 AM or later. */
export function suggestedDayEnd(past: number, branchEnd: number): number {
  if (past <= branchEnd) return 0;
  return Math.min(360, Math.max(USUAL_NIGHT_END, Math.ceil(past / 30) * 30));
}
