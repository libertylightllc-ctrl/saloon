import type { HoursDay } from './api';
import { breakNow, breaksOf, closedDay, overlap, type DayBreak } from './dayHours';

const lunch: DayBreak = { employee_id: null, key: 'lunch', name: null, from_min: 780, to_min: 840 };
const day = (over: Partial<HoursDay> = {}): HoursDay => ({
  date: '2027-02-12',
  starts_at: '2027-02-11T20:00:00Z',
  start_min: 0,
  end_min: 1440,
  special: null,
  open: null,
  breaks: [lunch],
  staff: null,
  ...over,
});
const closed = { id: 's', kind: 'closed' as const, name: null, holiday: null, names: null, estimated: false };

describe("a day's hours and breaks", () => {
  it('ranges: only what both share', () => {
    expect(overlap([[600, 900], [1200, 1560]], [[840, 1260]])).toEqual([[840, 900], [1200, 1260]]);
    expect(overlap([[600, 900]], [[900, 960]])).toEqual([]);
  });
  it("a person has the branch's breaks and their own, not a colleague's", () => {
    const own = { ...lunch, employee_id: 'a', from_min: 960, to_min: 990 };
    const d = day({ breaks: [lunch, own] });
    expect(breaksOf(d, 'a')).toEqual([lunch, own]);
    expect(breaksOf(d, 'b')).toEqual([lunch]);
    expect(breaksOf(d, null)).toEqual([lunch]);
  });
  it('no breaks on a closed day, outside the special hours, or before the hours are known', () => {
    expect(breaksOf(day({ special: closed, open: [] }), null)).toEqual([]);
    expect(closedDay(day({ special: closed }))).toBe(true);
    expect(breaksOf(day({ open: [[1200, 1560]] }), null)).toEqual([]);
    expect(breaksOf(undefined, null)).toEqual([]);
  });
  it('says when everyone is back, over breaks that touch', () => {
    const prayer: DayBreak = { ...lunch, key: 'friday_prayer', from_min: 735, to_min: 780 };
    const d = day({ breaks: [lunch, prayer] });
    expect(breakNow(d, 740)).toEqual({ now: prayer, until: 840 });
    expect(breakNow(d, 840)).toBeNull();
    expect(breakNow(d, 734)).toBeNull();
  });
});
