/**
 * The calendar's columns (Release 1): one per person who takes clients (their day off shown as such), "Any" for
 * visits with whoever is free, or one per room and "No Room" in the Rooms view. A stylist's own column comes first.
 */
import { leaveShift, shiftOf, type CalItem, type Column, type LeaveMark, type Shift } from './layout';

/** As takes_clients() in the database: these roles do not take clients. */
const NOT_CLIENT_ROLES = ['cashier', 'receptionist', 'accountant', 'assistant'];

export type CalendarView = 'staff' | 'rooms';

export function staffColumns(
  people: readonly { id: string; full_name: string; role_title: string }[],
  shifts: readonly Shift[],
  weekday: number,
  items: readonly CalItem[],
  anyLabel: string,
  me: string | null,
  leaves?: ReadonlyMap<string, LeaveMark>,
): Column[] {
  const columns: Column[] = people
    .filter((p) => !NOT_CLIENT_ROLES.includes(p.role_title))
    .map((p) => {
      const mark = leaves?.get(p.id);
      const column: Column = { key: p.id, kind: 'staff', id: p.id, name: p.full_name, shift: leaveShift(shiftOf(p.id, weekday, shifts), mark) };
      return mark ? { ...column, leave: mark.leave } : column;
    })
    .sort((a, b) => Number(b.id === me) - Number(a.id === me));
  // "Any" holds visits with whoever is free, and is the only column of a salon where nobody else takes clients yet.
  if (columns.length === 0 || items.some((i) => !i.employee_id && !i.busy)) {
    columns.push({ key: 'any', kind: 'any', id: null, name: anyLabel, shift: 'always' });
  }
  return columns;
}

export function roomColumns(
  rooms: readonly { id: string; name: string }[],
  items: readonly CalItem[],
  noRoomLabel: string,
): Column[] {
  const columns: Column[] = rooms.map((r) => ({ key: r.id, kind: 'room' as const, id: r.id, name: r.name, shift: 'always' }));
  if (items.some((i) => !i.room_id)) columns.push({ key: 'noRoom', kind: 'noRoom', id: null, name: noRoomLabel, shift: 'always' });
  return columns;
}

/** The column a visit sits in. */
export function columnKey(item: CalItem, view: CalendarView): string {
  return view === 'rooms' ? (item.room_id ?? 'noRoom') : (item.employee_id ?? 'any');
}

/** Whether nobody works that day (every person off). */
export const nobodyOnShift = (columns: readonly Column[]) =>
  columns.filter((c) => c.kind === 'staff').length > 0 &&
  columns.filter((c) => c.kind === 'staff').every((c) => c.shift === 'off');
