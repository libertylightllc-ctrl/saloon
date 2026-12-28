/**
 * The calendar's geometry (Release 1), pure and tested: the hours shown, each person's shift, which column a visit
 * sits in, side-by-side lanes for visits that overlap, and where a drag lands.
 *
 * Times are minutes after midnight on the salon's business day, in the salon's time zone. Rows are the booking slot
 * step (30 minutes, as book_slots offers them).
 */
import { fromZonedTime, toZonedTime } from 'date-fns-tz';

import type { DayBreak } from '@/features/hours/dayHours';
import type { BusinessDate } from '@/lib/dates';

export const STEP = 30;
export const DAY = 24 * 60;

export interface Shift {
  employee_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
}

/** A visit on the calendar; `busy` is someone else's booking a stylist sees without the client's name. */
export interface CalItem {
  id: string;
  status: 'booked' | 'waiting' | 'in_progress' | 'completed' | 'no_show' | 'cancelled';
  source: string;
  scheduled_at: string;
  duration_min: number;
  employee_id: string | null;
  room_id: string | null;
  customer_name: string | null;
  /** The customer, for her number and Member badge (Release 3.1); none for a guest or a busy time. */
  customer_id?: string | null;
  services: string[];
  busy?: boolean;
  /** Release 6B: the bath or the groom of a visit two people share; `visit`: the booking both blocks belong to. */
  part?: 'bath' | 'groom';
  /** Also of the two blocks around the free time inside a visit (Release 7). */
  visit?: string;
  /** Release 4: at the customer's home, with the minutes of travel before and after. */
  home?: boolean;
  travel_before_min?: number;
  travel_after_min?: number;
}

export type ShiftState = 'always' | 'off' | [number, number][];

export interface Column {
  key: string;
  kind: 'staff' | 'any' | 'room' | 'noRoom';
  id: string | null;
  name: string;
  shift: ShiftState;
  /** Approved leave that day (Release 2): all of it, or one half. */
  leave?: 'day' | 'morning' | 'afternoon';
  /** Special Hours close the branch that day: nobody has a Day Off, everyone is closed. */
  closed?: boolean;
  breaks?: DayBreak[];
}

/** A person's leave on the day, and where a half day splits (minutes from midnight). */
export interface LeaveMark {
  leave: 'day' | 'morning' | 'afternoon';
  split: number;
}

/** The hours someone works around their leave: none for a whole day, the other half for a half day. */
export function leaveShift(shift: ShiftState, mark: LeaveMark | undefined): ShiftState {
  if (!mark || shift === 'off') return shift;
  if (mark.leave === 'day') return 'off';
  const ranges: [number, number][] = shift === 'always' ? [[0, 1440]] : shift;
  const kept = ranges
    .map(([s, e]): [number, number] => (mark.leave === 'morning' ? [Math.max(s, mark.split), e] : [s, Math.min(e, mark.split)]))
    .filter(([s, e]) => s < e);
  return kept.length ? kept : 'off';
}

const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Minutes after the business day's midnight (can pass 24:00 for a visit running past midnight). */
export function minuteOfDay(at: string, date: BusinessDate, timeZone: string): number {
  const local = toZonedTime(new Date(at), timeZone);
  const [y, mo, d] = date.split('-').map(Number);
  const dayStart = new Date(y!, mo! - 1, d!);
  return Math.round((local.getTime() - dayStart.getTime()) / 60000);
}

/** The exact instant of a time on the business day, in the salon's time zone. */
export function instantAt(date: BusinessDate, minutes: number, timeZone: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const local = new Date(y!, mo! - 1, d!, 0, minutes);
  return fromZonedTime(local, timeZone).toISOString();
}

/** A person's working time that weekday: always (no shifts set at all), off (shifts, but not this day), or ranges. */
export function shiftOf(employeeId: string, weekday: number, shifts: readonly Shift[]): ShiftState {
  const mine = shifts.filter((s) => s.employee_id === employeeId);
  if (mine.length === 0) return 'always';
  const spans = (day: number) =>
    mine
      .filter((s) => s.weekday === day)
      .map((s): [number, number] => {
        const start = minutesOf(s.start_time);
        const end = minutesOf(s.end_time);
        return [start, end > start ? end : end + DAY];
      });
  // The end of the night before's shift, which this day shows only when the branch's day ended before it did.
  const night = spans((weekday + 6) % 7)
    .filter(([, end]) => end > DAY)
    .map(([, end]): [number, number] => [0, end - DAY]);
  const all = [...night, ...spans(weekday)];
  return all.length === 0 ? 'off' : all;
}

/** Whether a slot [from, to) is inside the shift. */
export function onShift(shift: ShiftState, from: number, to: number): boolean {
  if (shift === 'always') return true;
  if (shift === 'off') return false;
  return shift.some(([s, e]) => from >= s && to <= e);
}

/** The hours shown: opening hours, widened to every shift and visit of the day; whole slots. */
export function gridBounds(
  /** The branch's hours that day (usual or special); none said: 9 AM to 10 PM. */
  open: readonly (readonly [number, number])[] | null | undefined,
  shifts: readonly ShiftState[],
  spans: readonly [number, number][],
  /** The business day: it can start and end after midnight. */
  day: { start: number; end: number } = { start: 0, end: DAY },
): { start: number; end: number } {
  let start = open?.[0]?.[0] ?? 9 * 60;
  let end = open?.at(-1)?.[1] ?? 22 * 60;
  for (const s of shifts) {
    if (Array.isArray(s)) for (const [a, b] of s) [start, end] = [Math.min(start, a), Math.max(end, b)];
  }
  for (const [a, b] of spans) [start, end] = [Math.min(start, a), Math.max(end, b)];
  start = Math.max(day.start, Math.floor(start / STEP) * STEP);
  end = Math.min(day.end, Math.ceil(end / STEP) * STEP);
  return { start, end: Math.max(end, start + STEP) };
}

/**
 * The minute at the top of the calendar when it opens (owner, 28 Dec 2026): today an hour before now, so the red line is in
 * view; another day, or today outside the hours shown, half an hour before the first booking; none: the top.
 */
export function opensAtMinute(bounds: { start: number; end: number }, now: number | null, starts: readonly number[]): number {
  if (now !== null && now >= bounds.start && now <= bounds.end) return Math.max(bounds.start, now - 60);
  return starts.length ? Math.max(bounds.start, Math.min(...starts) - STEP) : bounds.start;
}

/** Side-by-side lanes for visits that overlap in one column. */
export function lanes(spans: readonly { id: string; start: number; end: number }[]): Map<string, { lane: number; of: number }> {
  const sorted = [...spans].sort((a, b) => a.start - b.start || a.end - b.end);
  const out = new Map<string, { lane: number; of: number }>();
  let cluster: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const c of cluster) out.set(c.id, { lane: c.lane, of: laneEnds.length });
    cluster = [];
    laneEnds = [];
  };
  for (const s of sorted) {
    if (s.start >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= s.start);
    if (lane < 0) lane = laneEnds.push(s.end) - 1;
    else laneEnds[lane] = s.end;
    cluster.push({ id: s.id, lane });
    clusterEnd = Math.max(clusterEnd, s.end);
  }
  flush();
  return out;
}

/** A visit with its travel: from leaving to being back. */
export const withTravel = (item: CalItem, [start, end]: [number, number]): [number, number] => [
  start - (item.travel_before_min ?? 0),
  end + (item.travel_after_min ?? 0),
];

/**
 * The travel around one column's home visits, to draw between them: never over a visit, and once between two homes
 * (as the free times count it).
 */
export function travelBlocks(visits: readonly { item: CalItem; start: number; end: number }[]): { start: number; end: number }[] {
  const raw = visits
    .flatMap(({ item, start, end }) => [
      { start: start - (item.travel_before_min ?? 0), end: start },
      { start: end, end: end + (item.travel_after_min ?? 0) },
    ])
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const r of raw) {
    const last = merged[merged.length - 1];
    if (last && r.start < last.end) last.end = Math.max(last.end, r.end);
    else merged.push({ ...r });
  }
  // What a visit covers is not travel.
  return visits.reduce(
    (left, v) =>
      left.flatMap((r) =>
        v.end <= r.start || v.start >= r.end
          ? [r]
          : [
              { start: r.start, end: Math.min(r.end, v.start) },
              { start: Math.max(r.start, v.end), end: r.end },
            ].filter((x) => x.end > x.start),
      ),
    merged,
  );
}

/** Where a block sits: top and height in pixels. */
export function blockBox(start: number, end: number, bounds: { start: number; end: number }, row: number) {
  const top = ((Math.max(start, bounds.start) - bounds.start) / STEP) * row;
  const bottom = ((Math.min(Math.max(end, start + STEP / 2), bounds.end) - bounds.start) / STEP) * row;
  return { top, height: Math.max(bottom - top, row / 2) };
}

/** A drag: the column it lands in (columns run right to left in Arabic and Urdu) and the slot under its top. */
export function dropAt(
  from: { column: number; start: number },
  move: { dx: number; dy: number },
  size: { column: number; row: number; columns: number },
  bounds: { start: number; end: number },
  duration: number,
  rtl: boolean,
): { column: number; start: number } {
  const shift = Math.round(move.dx / size.column) * (rtl ? -1 : 1);
  const column = Math.min(size.columns - 1, Math.max(0, from.column + shift));
  const steps = Math.round(move.dy / size.row);
  const latest = Math.max(bounds.start, bounds.end - Math.ceil(duration / STEP) * STEP);
  const start = Math.min(latest, Math.max(bounds.start, Math.round(from.start / STEP) * STEP + steps * STEP));
  return { column, start };
}

/**
 * A pet with a bather and a groomer (Release 6B): one block for each, in their own column. The groom keeps the booking's
 * id; both open the same booking.
 */
export function pairBlocks(item: CalItem, pair: { bather_id: string | null; bath_min: number | null }): CalItem[] {
  if (!pair.bather_id || !pair.bath_min || pair.bath_min >= item.duration_min) return [item];
  const groomAt = new Date(new Date(item.scheduled_at).getTime() + pair.bath_min * 60_000).toISOString();
  return [
    { ...item, id: `${item.id}-bath`, visit: item.id, part: 'bath', employee_id: pair.bather_id, duration_min: pair.bath_min },
    { ...item, visit: item.id, part: 'groom', scheduled_at: groomAt, duration_min: item.duration_min - pair.bath_min },
  ];
}

/**
 * A visit with free time inside (Release 7): its work before and its work after, with the gap left open to book into. The
 * first keeps the booking's id; both open and move the same booking.
 */
export function freeBlocks(item: CalItem, gap: { free_from_min: number | null; free_min: number | null }): CalItem[] {
  if (!gap.free_from_min || !gap.free_min || gap.free_from_min + gap.free_min >= item.duration_min) return [item];
  const again = gap.free_from_min + gap.free_min;
  return [
    { ...item, visit: item.id, duration_min: gap.free_from_min },
    {
      ...item,
      id: `${item.id}-after`,
      visit: item.id,
      scheduled_at: new Date(new Date(item.scheduled_at).getTime() + again * 60_000).toISOString(),
      duration_min: item.duration_min - again,
    },
  ];
}

/** How many whole lines fit under the name in a block this high (its edges take 6). */
export const linesUnderName = (height: number, name: number, line: number) => Math.max(0, Math.floor((height - 6 - name + 1) / line));

/** When a booking starts after one of its blocks was dropped: the whole visit moves by the same steps. */
export const visitStart = (visit: number, part: number, dropped: number): number => {
  const slot = (m: number) => Math.round(m / STEP) * STEP;
  return slot(visit) + dropped - slot(part);
};

/** "16:00" for a minute of the day. */
export const slotLabel = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** Only booked visits move, never walk-ins or visits under way, done, missed or cancelled. */
export const canDrag = (item: CalItem) => item.status === 'booked' && item.source !== 'walk_in' && !item.busy;
