import { isOpen, visitAt, visitsOf, type PlannedDate } from './dates';

const free = (at: string): PlannedDate => ({ at, state: 'free', nearest: null });
const busy: PlannedDate = { at: '2027-02-10T06:00:00+00:00', state: 'busy', nearest: '2027-02-11T06:00:00+00:00' };
const dates = [free('2027-01-13T06:00:00+00:00'), busy, free('2027-03-10T06:00:00+00:00')];

describe('the dates of a repeat', () => {
  it('waits for an answer to every date that does not fit', () => {
    expect(isOpen(busy, {})).toBe(true);
    expect(visitsOf(dates, {})).toBeNull();
    expect(visitsOf(undefined, {})).toBeNull();
  });
  it('takes the nearest time, or skips', () => {
    expect(visitsOf(dates, { [busy.at]: 'nearest' })).toEqual([dates[0]!.at, busy.nearest, dates[2]!.at]);
    expect(visitsOf(dates, { [busy.at]: 'skip' })).toEqual([dates[0]!.at, dates[2]!.at]);
  });
  it('a free date can be skipped too', () => {
    expect(visitAt(dates[2]!, { [dates[2]!.at]: 'skip' })).toBeNull();
    expect(visitAt(dates[2]!, {})).toBe(dates[2]!.at);
  });
  it('two dates that end at the same time are one visit', () => {
    const other: PlannedDate = { at: '2027-02-11T06:30:00+00:00', state: 'busy', nearest: busy.nearest };
    expect(visitsOf([busy, other], { [busy.at]: 'nearest', [other.at]: 'nearest' })).toEqual([busy.nearest]);
  });
});
