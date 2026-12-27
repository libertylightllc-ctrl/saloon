/**
 * The calendar's columns (Release 1): one per person who takes clients (their day off shown as such), "Any" for
 * visits with whoever is free, or one per room and "No Room" in the Rooms view. A stylist's own column comes first.
 */
import type { HoursDay } from '@/features/hours/api';
import { breaksOf, closedDay, overlap } from '@/features/hours/dayHours';
import { takesClients } from '@/features/staff/roles';

import { leaveShift, shiftOf, type CalItem, type Column, type LeaveMark, type Shift, type ShiftState } from './layout';

export type CalendarView = 'staff' | 'rooms';

/** Only the part of a shift inside the business day and, when the branch has said them, its hours. */
function within(shift: ShiftState, day: HoursDay | undefined): ShiftState {
  if (!day || shift === 'off') return shift;
  if (shift === 'always') return day.open === null ? 'always' : day.open.length ? day.open : 'off';
  const inDay = overlap(shift, [[day.start_min, day.end_min]]);
  const kept = day.open === null ? inDay : overlap(inDay, day.open);
  return kept.length ? kept : 'off';
}

/** A column with the branch's hours and breaks of that day. */
function withDay(column: Column, day: HoursDay | undefined): Column {
  const breaks = breaksOf(day, column.kind === 'staff' ? column.id : null);
  return { ...column, shift: within(column.shift, day), ...(closedDay(day) ? { closed: true } : {}), ...(breaks.length ? { breaks } : {}) };
}

export function staffColumns(
  people: readonly { id: string; full_name: string; role_title: string }[],
  shifts: readonly Shift[],
  weekday: number,
  items: readonly CalItem[],
  anyLabel: string,
  me: string | null,
  leaves?: ReadonlyMap<string, LeaveMark>,
  day?: HoursDay,
): Column[] {
  const columns: Column[] = people
    .filter((p) => takesClients(p.role_title))
    .map((p) => {
      const mark = leaves?.get(p.id);
      // On a day with Special Hours the database says when each person works; else their weekly shifts do.
      const special = day?.staff?.[p.id];
      const shift: ShiftState = special ? (special.length ? special : 'off') : shiftOf(p.id, weekday, shifts);
      const column = withDay({ key: p.id, kind: 'staff', id: p.id, name: p.full_name, shift: leaveShift(shift, mark) }, day);
      return mark ? { ...column, leave: mark.leave } : column;
    })
    .sort((a, b) => Number(b.id === me) - Number(a.id === me));
  // "Any" holds visits with whoever is free, and is the only column of a salon where nobody else takes clients yet.
  if (columns.length === 0 || items.some((i) => !i.employee_id && !i.busy)) {
    columns.push(withDay({ key: 'any', kind: 'any', id: null, name: anyLabel, shift: 'always' }, day));
  }
  return columns;
}

export function roomColumns(
  rooms: readonly { id: string; name: string }[],
  items: readonly CalItem[],
  noRoomLabel: string,
  day?: HoursDay,
): Column[] {
  const columns: Column[] = rooms.map((r) => ({ key: r.id, kind: 'room' as const, id: r.id, name: r.name, shift: 'always' }));
  if (items.some((i) => !i.room_id)) columns.push({ key: 'noRoom', kind: 'noRoom', id: null, name: noRoomLabel, shift: 'always' });
  return columns.map((c) => withDay(c, day));
}

/** The column a visit sits in. */
export function columnKey(item: CalItem, view: CalendarView): string {
  return view === 'rooms' ? (item.room_id ?? 'noRoom') : (item.employee_id ?? 'any');
}

/** Whether nobody works that day (every person off). */
export const nobodyOnShift = (columns: readonly Column[]) =>
  columns.filter((c) => c.kind === 'staff').length > 0 &&
  columns.filter((c) => c.kind === 'staff').every((c) => c.shift === 'off');

/** How many bookings each column has that day. The two parts of one booking (its bath and its groom, or around its free time) count once. */
export function bookingsPer(items: readonly CalItem[], view: CalendarView): Map<string, number> {
  const seen = new Map<string, Set<string>>();
  for (const item of items) {
    const key = columnKey(item, view);
    seen.set(key, (seen.get(key) ?? new Set()).add(item.visit ?? item.id));
  }
  return new Map([...seen].map(([key, visits]) => [key, visits.size]));
}

/**
 * Whose column a phone opens (owner's layout brief, 28 Dec 2026): the person signed in when they have a booking, else the
 * first person with one. Nobody has one: the person signed in, else the first.
 */
export function opensOn(columns: readonly Column[], bookings: ReadonlyMap<string, number>, me: string | null): Column | undefined {
  const mine = columns.find((c) => c.kind === 'staff' && c.id === me);
  if (mine && bookings.get(mine.key)) return mine;
  return columns.find((c) => bookings.get(c.key)) ?? mine ?? columns[0];
}
