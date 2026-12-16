import { formatDays, leaveDays } from './labels';

describe('leave days (Release 2)', () => {
  it('counts every calendar day from the first to the last; a half day is half', () => {
    expect(leaveDays({ start_date: '2026-07-01', end_date: '2026-07-01', half: null })).toBe(1);
    expect(leaveDays({ start_date: '2026-07-30', end_date: '2026-08-02', half: null })).toBe(4);
    expect(leaveDays({ start_date: '2026-07-01', end_date: '2026-07-01', half: 'morning' })).toBe(0.5);
    // Across the end of February in a leap year.
    expect(leaveDays({ start_date: '2028-02-28', end_date: '2028-03-01', half: null })).toBe(3);
  });

  it('writes days as people say them', () => {
    expect([formatDays(3), formatDays(2.5), formatDays(-1), formatDays(26.5), formatDays(0.30000000000000004)]).toEqual([
      '3',
      '2.5',
      '-1',
      '26.5',
      '0.3',
    ]);
  });
});
