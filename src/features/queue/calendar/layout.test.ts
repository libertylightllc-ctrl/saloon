import { columnKey, nobodyOnShift, roomColumns, staffColumns } from './columns';
import { blockBox, canDrag, dropAt, gridBounds, instantAt, leaveShift, lanes, minuteOfDay,
  opensAtMinute, freeBlocks, onShift, shiftOf, slotLabel, type CalItem, type Shift, linesUnderName, pairBlocks, visitStart } from './layout';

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
    expect(gridBounds([[540, 1320]], [], [])).toEqual({ start: 540, end: 1320 });
    expect(gridBounds([[600, 840], [960, 1200]], [[[480, 1200]]], [[1290, 1335]])).toEqual({ start: 480, end: 1350 });
    expect(gridBounds(null, ['always', 'off'], [])).toEqual({ start: 540, end: 1320 });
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
      ['any', 'always'],
      ['leo', [[600, 1080]]],
      ['raj', 'off'],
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
    expect(cols.map((c) => c.key)).toEqual(['noRoom', 'r1']);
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

describe('calendar with Special Hours and breaks (22 Dec 2026)', () => {
  const person = { id: 'a', full_name: 'Amir', role_title: 'barber' };
  const shifts = [{ employee_id: 'a', weekday: 5, start_time: '20:00:00', end_time: '02:00:00' }];
  const base = {
    date: '2027-02-12', starts_at: '2027-02-11T20:00:00Z', start_min: 0, end_min: 1440, special: null, open: null, breaks: [], staff: null,
  };
  const special = { id: 's', kind: 'open' as const, name: null, holiday: 'ramadan', names: null, estimated: true };
  const columns = (day: Parameters<typeof staffColumns>[7], weekday = 5) => staffColumns([person], shifts, weekday, [], 'Any', null, undefined, day);

  it("a night shift stops where the business day ends, and its rest shows on the next day", () => {
    expect(columns(base)[0]!.shift).toEqual([[1200, 1440]]);
    expect(columns({ ...base, end_min: 1680 })[0]!.shift).toEqual([[1200, 1560]]);
    expect(columns({ ...base, date: '2027-02-13' }, 6)[0]!.shift).toEqual([[0, 120]]);
    // The day before ended at 4 AM: nothing of its night is left for Saturday.
    expect(columns({ ...base, date: '2027-02-13', start_min: 240 }, 6)[0]!.shift).toBe('off');
  });
  it('special hours replace the shift, and a closed day has no hours for anyone', () => {
    expect(columns({ ...base, end_min: 1680, special, open: [[1200, 1560]], staff: { a: [[1260, 1500]] } })[0]!.shift).toEqual([[1260, 1500]]);
    const shut = columns({ ...base, special: { ...special, kind: 'closed' }, open: [], staff: { a: [] } })[0]!;
    expect(shut).toMatchObject({ shift: 'off', closed: true });
  });
  it('the grid runs to the end of the night, and no further', () => {
    expect(gridBounds(null, [[[1200, 1560]]], [], { start: 240, end: 1680 })).toEqual({ start: 540, end: 1560 });
    expect(gridBounds(null, [[[1200, 1560]]], [])).toEqual({ start: 540, end: 1440 });
  });
  it('a break is on the column of whoever has it', () => {
    const lunch = { employee_id: null, key: 'lunch' as const, name: null, from_min: 780, to_min: 840 };
    expect(columns({ ...base, breaks: [lunch, { ...lunch, employee_id: 'b' }] })[0]!.breaks).toEqual([lunch]);
  });
});

describe('a bather and a groomer (Release 6B)', () => {
  const item = {
    id: 'v', status: 'booked' as const, source: 'phone', scheduled_at: '2026-12-29T06:00:00.000Z', duration_min: 90,
    employee_id: 'groomer', room_id: null, customer_name: 'Milo', services: ['Full Groom'],
  };
  it('is one block for each person, one after the other, both for the same booking', () => {
    const [bath, groom] = pairBlocks(item, { bather_id: 'bather', bath_min: 35 });
    expect(bath).toMatchObject({ id: 'v-bath', visit: 'v', part: 'bath', employee_id: 'bather', scheduled_at: item.scheduled_at, duration_min: 35 });
    expect(groom).toMatchObject({ id: 'v', visit: 'v', part: 'groom', employee_id: 'groomer', scheduled_at: '2026-12-29T06:35:00.000Z', duration_min: 55 });
    expect(pairBlocks(item, { bather_id: null, bath_min: null })).toEqual([item]);
  });
  it('a short block shows only the lines that fit', () => {
    // 60 px for half an hour; the name and a line are 20 and 16 px in English, 22 and 19 in Arabic.
    const at = (min: number, name: number, line: number) => linesUnderName((min * 60) / 30, name, line);
    expect([at(30, 20, 16), at(25, 20, 16), at(15, 20, 16)]).toEqual([2, 1, 0]);
    expect([at(35, 22, 19), at(30, 22, 19), at(15, 22, 19)]).toEqual([2, 1, 0]);
  });
  it('opens today an hour before now, another day before its first booking', () => {
    const bounds = { start: 540, end: 1320 };
    expect(opensAtMinute(bounds, 930, [600])).toBe(870);
    expect(opensAtMinute(bounds, 560, [600])).toBe(540);
    expect(opensAtMinute(bounds, null, [900, 720])).toBe(690);
    expect(opensAtMinute(bounds, 1400, [720])).toBe(690);
    expect(opensAtMinute(bounds, null, [])).toBe(540);
  });
  it('dropping either block moves the whole visit by the same steps', () => {
    // 10:00 with the groom at 10:35, dropped an hour later (its block snaps to 11:30).
    expect(visitStart(600, 635, 690)).toBe(660);
    expect(visitStart(600, 600, 570)).toBe(570);
  });
});

describe('free time inside a visit (Release 7 A-2)', () => {
  const colour = item({ id: 'v', duration_min: 90 });
  it('draws the gap open: two blocks of one visit', () => {
    const [before, after] = freeBlocks(colour, { free_from_min: 30, free_min: 40 });
    expect(before).toMatchObject({ id: 'v', visit: 'v', duration_min: 30, scheduled_at: colour.scheduled_at });
    expect(after).toMatchObject({ id: 'v-after', visit: 'v', duration_min: 20, scheduled_at: '2026-12-15T13:10:00.000Z' });
  });
  it('one block without a gap, or when nothing is left after it', () => {
    expect(freeBlocks(colour, { free_from_min: null, free_min: null })).toEqual([colour]);
    expect(freeBlocks(colour, { free_from_min: 50, free_min: 40 })).toEqual([colour]);
  });
});
