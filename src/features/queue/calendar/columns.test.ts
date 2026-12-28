import { bookedFirst, bookingsPer, inOrder, opensOn } from './columns';
import type { CalItem, Column } from './layout';

const item = (id: string, employee_id: string | null, more: Partial<CalItem> = {}): CalItem => ({
  id, employee_id, room_id: null, status: 'booked', source: 'phone', scheduled_at: '2026-12-29T08:00:00Z', duration_min: 30, customer_name: null, services: [], ...more,
});
const column = (id: string): Column => ({ key: id, kind: id === 'any' ? 'any' : 'staff', id: id === 'any' ? null : id, name: id, shift: 'always' });
const team = ['sara', 'adam', 'mia', 'any'].map(column);

it('counts a booking once for each person, whatever its parts', () => {
  const n = bookingsPer(
    [item('1', 'adam'), item('2', 'adam', { visit: 'v' }), item('3', 'adam', { visit: 'v' }), item('4-bath', 'mia', { visit: 'p', part: 'bath' }), item('4', 'adam', { visit: 'p', part: 'groom' }), item('5', null)],
    'staff',
  );
  expect(Object.fromEntries(n)).toEqual({ adam: 3, mia: 1, any: 1 });
  expect(Object.fromEntries(bookingsPer([item('1', 'adam', { room_id: 'r1' }), item('2', 'mia')], 'rooms'))).toEqual({ r1: 1, noRoom: 1 });
});

const some = (n: Record<string, number>) => new Map(Object.entries(n));

it('opens a stylist on their own day, also an empty one, and everyone else on the first person with a booking', () => {
  const on = (n: Record<string, number>, stylist: string | null) => opensOn(team, some(n), stylist)?.key;
  expect(on({ adam: 1, mia: 2 }, 'mia')).toBe('mia');
  expect(on({ adam: 1 }, 'mia')).toBe('mia');
  expect(on({}, 'mia')).toBe('mia');
  expect(on({ adam: 1 }, null)).toBe('adam');
  expect(on({ any: 1 }, null)).toBe('any');
  expect(on({}, null)).toBe('sara');
  expect(opensOn([], new Map(), null)).toBeUndefined();
});

it('puts who has bookings first, and keeps that order when the bookings change', () => {
  const order = bookedFirst(team, some({ mia: 2, adam: 1 }));
  expect(order).toEqual(['adam', 'mia', 'sara', 'any']);
  // "Any" with a booking stands first of all (owner, 28 Dec 2026).
  expect(bookedFirst([team[3]!, ...team.slice(0, 3)], some({ any: 1, adam: 1 }))).toEqual(['any', 'adam', 'sara', 'mia']);
  expect(bookedFirst(team, new Map())).toEqual(['sara', 'adam', 'mia', 'any']);
  expect(inOrder(team, order).map((c) => c.key)).toEqual(order);
  // "Any" came later, and Mia is gone: the others stay where they were.
  expect(inOrder(team.filter((c) => c.key !== 'mia'), ['adam', 'mia', 'sara']).map((c) => c.key)).toEqual(['adam', 'sara', 'any']);
});
