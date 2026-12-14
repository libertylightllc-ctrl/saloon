import type { Dashboard } from './api';
import { dayPattern, earlierCash, olderUnclosed } from './earlierDays';

const closing = (extra: Partial<NonNullable<Dashboard['closing']>>): Dashboard['closing'] => ({
  today_status: 'open',
  pending_approval: 0,
  pending: [],
  unclosed_days: [],
  ...extra,
});

describe('Expected cash that carries earlier days (A-to-Z answers, 14 Dec 2026)', () => {
  it('names the last approved count when the expected cash carries earlier days', () => {
    expect(earlierCash(closing({ earlier_cash: true, last_count: '2026-10-03' }))).toEqual({ lastCount: '2026-10-03' });
  });

  it('says the drawer was never counted when no count was approved yet', () => {
    expect(earlierCash(closing({ earlier_cash: true, last_count: null }))).toEqual({ lastCount: null });
  });

  it('says nothing when the expected cash carries no earlier day', () => {
    expect(earlierCash(closing({ earlier_cash: false, last_count: '2026-12-13', unclosed_days: ['2026-12-12'] }))).toBeNull();
  });

  it('says nothing on a database before migration 157', () => {
    expect(earlierCash(closing({ unclosed_days: ['2026-12-13'] }))).toBeNull();
    expect(earlierCash(undefined)).toBeNull();
  });
});

describe('The pattern for a day on Home', () => {
  it('adds the year only for another year, to any base pattern', () => {
    expect(dayPattern('2026-10-04', '2026-12-14')).toBe('EEE d MMM');
    expect(dayPattern('2025-10-04', '2026-12-14')).toBe('EEE d MMM yyyy');
    expect(dayPattern('2025-10-04', '2026-12-14', "'يوم' EEEE d MMM")).toBe("'يوم' EEEE d MMM yyyy");
  });
});

describe('Days older than a week that were never closed', () => {
  it('gives the oldest and how many more', () => {
    expect(olderUnclosed(closing({ unclosed_older: { count: 1, oldest: '2026-10-04' } }))).toEqual({ oldest: '2026-10-04', more: 0 });
    expect(olderUnclosed(closing({ unclosed_older: { count: 4, oldest: '2026-10-04' } }))).toEqual({ oldest: '2026-10-04', more: 3 });
  });

  it('gives nothing when there are none, or on an older database', () => {
    expect(olderUnclosed(closing({ unclosed_older: { count: 0, oldest: null } }))).toBeNull();
    expect(olderUnclosed(closing({}))).toBeNull();
    expect(olderUnclosed(undefined)).toBeNull();
  });
});

describe('Home dates', () => {
  it('adds the year only for another year', () => {
    expect(dayPattern('2026-10-03', '2026-12-14')).toBe('EEE d MMM');
    expect(dayPattern('2025-12-30', '2026-01-02')).toBe('EEE d MMM yyyy');
  });
});
