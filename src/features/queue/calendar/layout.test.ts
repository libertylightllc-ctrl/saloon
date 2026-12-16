import { columnKey, nobodyOnShift, roomColumns, staffColumns } from './columns';
import {
  blockBox,
  canDrag,
  dropAt,
  gridBounds,
  instantAt,
  leaveShift,
  lanes,
  minuteOfDay,
  onShift,
  shiftOf,
  slotLabel,
  type CalItem,
  type Shift,
} from './layout';

const item = (over: Partial<CalItem>): CalItem => ({
  id: 'x',
  status: 'booked',
  source: 'staff',
  scheduled_at: '2026-12-15T12:00:00Z',
  duration_min: 30,
  employee_id: 'leo',
  room_id: null,
  customer_name: 'Kenji',
  services: [],
  ...over,
});

const shifts: Shift[] = [
  { employee_id: 'leo', weekday: 2, start_time: '10:00:00', end_time: '18:00:00' },
  { employee_id: 'raj', weekday: 3, start_time: '12:00', end_time: '20:00' },
];

describe('calendar layout (Release 1)', () => {
  it('times are on the salon clock, whatever the time zone', () => {
    expect(minuteOfDay('2026-12-15T12:00:00Z', '2026-12-15', 'Asia/Dubai')).toBe(16 * 60);
    expect(minuteOfDay('2026-12-15T12:00:00Z', '2026-12-15', 'America/New_York')).toBe(7 * 60);
    expect(minuteOfDay('2026-12-15T21:30:00Z', '2026-12-16', 'Asia/Dubai')).toBe(90);
    expect(instantAt('2026-12-15', 16 * 60, 'Asia/Dubai')).toBe('2026-12-15T12:00:00.000Z');
    expect(instantAt('2026-12-15', 7 * 60, 'America/New_York')).toBe('2026-12-15T12:00:00.000Z');
  });

  it('shifts: always without a roster, off on a day without a shift, the hours otherwise', () => {
    expect(shiftOf('sam', 2, shifts)).toBe('always');
    expect(shiftOf('raj', 2, shifts)).toBe('off');
    expect(shiftOf('leo', 2, shifts)).toEqual([[600, 1080]]);
    expect(onShift([[600, 1080]], 1050, 1080)).toBe(true);
    expect(onShift([[600, 1080]], 1080, 1110)).toBe(false);
    expect(onShift('off', 600, 630)).toBe(false);
  });

  it('shows the opening hours, widened to every shift and visit', () => {
    expect(gridBounds('09:00', '22:00', [], [])).toEqual({ start: 540, end: 1320 });
    expect(gridBounds('10:00', '20:00', [[[480, 1200]]], [[1290, 1335]])).toEqual({ start: 480, end: 1350 });
    expect(gridBounds(undefined, undefined, ['always', 'off'], [])).toEqual({ start: 540, end: 1320 });
  });

  it('puts overlapping visits side by side', () => {
    const out = lanes([
      { id: 'a', start: 600, end: 660 },
      { id: 'b', start: 630, end: 690 },
      { id: 'c', start: 660, end: 720 },
      { id: 'd', start: 800, end: 830 },
    ]);
    expect(out.get('a')).toEqual({ lane: 0, of: 2 });
    expect(out.get('b')).toEqual({ lane: 1, of: 2 });
    expect(out.get('c')).toEqual({ lane: 0, of: 2 });
    expect(out.get('d')).toEqual({ lane: 0, of: 1 });
  });

  it('sizes a block by its time', () => {
    expect(blockBox(600, 660, { start: 540, end: 1320 }, 40)).toEqual({ top: 80, height: 80 });
    expect(blockBox(500, 560, { start: 540, end: 1320 }, 40)).toEqual({ top: 0, height: 26.666666666666664 });
  });

  it('a drag lands on whole slots and the column it is over; right to left in Arabic and Urdu', () => {
    const size = { column: 200, row: 40, columns: 3 };
    const bounds = { start: 540, end: 1320 };
    expect(dropAt({ column: 0, start: 600 }, { dx: 210, dy: 85 }, size, bounds, 60, false)).toEqual({ column: 1, start: 660 });
    expect(dropAt({ column: 1, start: 600 }, { dx: 210, dy: 0 }, size, bounds, 60, true)).toEqual({ column: 0, start: 600 });
    expect(dropAt({ column: 0, start: 600 }, { dx: -500, dy: -9999 }, size, bounds, 60, false)).toEqual({ column: 0, start: 540 });
    expect(dropAt({ column: 2, start: 600 }, { dx: 999, dy: 9999 }, size, bounds, 60, false)).toEqual({ column: 2, start: 1260 });
  });

  it('only booked visits are dragged', () => {
    expect(canDrag(item({}))).toBe(true);
    expect(canDrag(item({ source: 'walk_in' }))).toBe(false);
    expect(canDrag(item({ status: 'in_progress' }))).toBe(false);
    expect(canDrag(item({ status: 'completed' }))).toBe(false);
    expect(canDrag(item({ status: 'cancelled' }))).toBe(false);
    expect(canDrag(item({ busy: true }))).toBe(false);
    expect(slotLabel(990)).toBe('16:30');
  });
});

describe('calendar columns (Release 1)', () => {
  const people = [
    { id: 'leo', full_name: 'Leo', role_title: 'staff' },
    { id: 'raj', full_name: 'Raj', role_title: 'staff' },
    { id: 'dina', full_name: 'Dina', role_title: 'receptionist' },
  ];

  it('one column per person who takes clients, the day off kept; Any when a visit has nobody yet', () => {
    const cols = staffColumns(people, shifts, 2, [item({}), item({ id: 'y', employee_id: null })], 'Any Barber', null);
    expect(cols.map((c) => [c.key, c.shift])).toEqual([
      ['leo', [[600, 1080]]],
      ['raj', 'off'],
      ['any', 'always'],
    ]);
  });

  it("a stylist's own column comes first", () => {
    expect(staffColumns(people, shifts, 2, [], 'Any', 'raj').map((c) => c.key)).toEqual(['raj', 'leo']);
  });

  it('a salon where only the owner takes clients gets an Any column to book in', () => {
    const owner = [{ id: 'c', full_name: 'Cashier', role_title: 'cashier' }];
    expect(staffColumns(owner, [], 2, [], 'Any Barber', null)).toEqual([
      { key: 'any', kind: 'any', id: null, name: 'Any Barber', shift: 'always' },
    ]);
  });

  it('rooms, and No Room for visits without one', () => {
    const cols = roomColumns([{ id: 'r1', name: 'Room 1' }], [item({ room_id: null })], 'No Room');
    expect(cols.map((c) => c.key)).toEqual(['r1', 'noRoom']);
    expect(columnKey(item({ room_id: 'r1' }), 'rooms')).toBe('r1');
    expect(columnKey(item({ employee_id: null }), 'staff')).toBe('any');
  });

  it('knows when nobody works', () => {
    expect(nobodyOnShift(staffColumns(people, shifts, 4, [], 'Any', null))).toBe(true);
    expect(nobodyOnShift(staffColumns(people, shifts, 2, [], 'Any', null))).toBe(false);
    const sam = { id: 'sam', full_name: 'Sam', role_title: 'staff' };
    expect(nobodyOnShift(staffColumns([...people, sam], shifts, 4, [], 'Any', null))).toBe(false);
  });
});

describe('calendar leave (Release 2)', () => {
  const people = [
    { id: 'leo', full_name: 'Leo', role_title: 'staff' },
    { id: 'raj', full_name: 'Raj', role_title: 'staff' },
  ];

  it('a day of leave: no working hours that day, whatever the roster says', () => {
    expect(leaveShift([[600, 1080]], { leave: 'day', split: 840 })).toBe('off');
    expect(leaveShift('always', { leave: 'day', split: 840 })).toBe('off');
  });

  it('a half day keeps the other half of the shift, split in its middle', () => {
    // Leo works 10:00–18:00: the middle is 14:00.
    expect(leaveShift([[600, 1080]], { leave: 'morning', split: 840 })).toEqual([[840, 1080]]);
    expect(leaveShift([[600, 1080]], { leave: 'afternoon', split: 840 })).toEqual([[600, 840]]);
    // No roster: works all day, so a morning off leaves the afternoon on.
    expect(leaveShift('always', { leave: 'morning', split: 840 })).toEqual([[840, 1440]]);
    // A Day Off stays a Day Off, and no leave changes nothing.
    expect(leaveShift('off', { leave: 'afternoon', split: 840 })).toBe('off');
    expect(leaveShift([[600, 1080]], undefined)).toEqual([[600, 1080]]);
  });

  it('the column says On Leave (or which half), and its hours follow', () => {
    const leaves = new Map([
      ['leo', { leave: 'day' as const, split: 840 }],
      ['raj', { leave: 'morning' as const, split: 960 }],
    ]);
    const tuesday = staffColumns(people, shifts, 2, [], 'Any', null, leaves);
    expect(tuesday.map((c) => [c.key, c.leave, c.shift])).toEqual([
      ['leo', 'day', 'off'],
      // Raj has no shift on Tuesdays: a Day Off, still marked with the leave.
      ['raj', 'morning', 'off'],
    ]);
    const wednesday = staffColumns(people, shifts, 3, [], 'Any', null, leaves);
    expect(wednesday.find((c) => c.key === 'raj')).toMatchObject({ leave: 'morning', shift: [[960, 1200]] });
    expect(nobodyOnShift(tuesday)).toBe(true);
    expect(staffColumns(people, shifts, 2, [], 'Any', null).every((c) => c.leave === undefined)).toBe(true);
  });
});
