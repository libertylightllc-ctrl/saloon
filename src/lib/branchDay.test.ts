import { branchDay, branchDayBounds, branchMonth, branchToday, setBranchDays } from './branchDay';

const TZ = 'Asia/Dubai';
const day = (date: string, at: string) => ({ date, starts_at: at });

afterEach(() => setBranchDays(null));

describe('the branch day', () => {
  it('is the calendar day when nothing is set', () => {
    expect(branchDay('2027-02-09T20:30:00Z', TZ)).toBe('2027-02-10');
    expect(branchDayBounds('2027-02-10', TZ).start.toISOString()).toBe('2027-02-09T20:00:00.000Z');
  });

  it('keeps the hours after midnight in the night before', () => {
    setBranchDays({
      days: [
        day('2027-02-27', '2027-02-27T04:00:00+04:00'),
        day('2027-02-28', '2027-02-28T04:00:00+04:00'),
        day('2027-03-01', '2027-03-01T04:00:00+04:00'),
        day('2027-03-02', '2027-03-02T04:00:00+04:00'),
      ],
    });
    expect(branchToday(TZ, new Date('2027-03-01T01:30:00+04:00'))).toBe('2027-02-28');
    expect(branchMonth(TZ, new Date('2027-03-01T01:30:00+04:00'))).toBe('2027-02');
    expect(branchToday(TZ, new Date('2027-03-01T04:00:00+04:00'))).toBe('2027-03-01');
    expect(branchDayBounds('2027-02-28', TZ).end.toISOString()).toBe('2027-03-01T00:00:00.000Z');
  });

  it('falls back to the calendar outside the days it knows', () => {
    setBranchDays({ days: [day('2027-02-27', '2027-02-27T04:00:00+04:00'), day('2027-02-28', '2027-02-28T04:00:00+04:00')] });
    expect(branchDay('2027-04-01T01:30:00+04:00', TZ)).toBe('2027-04-01');
    expect(branchDay('2027-01-01T01:30:00+04:00', TZ)).toBe('2027-01-01');
  });
});
