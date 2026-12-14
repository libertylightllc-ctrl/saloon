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
  it('names the last count when a day after it was never closed', () => {
    expect(earlierCash(closing({ last_count: '2026-10-03', unclosed_older: { count: 1, oldest: '2026-10-04' } }))).toEqual({
      lastCount: '2026-10-03',
    });
    expect(earlierCash(closing({ last_count: '2026-12-12', unclosed_days: ['2026-12-13'], unclosed_older: { count: 0, oldest: null } }))).toEqual({
      lastCount: '2026-12-12',
    });
  });

  it('says the drawer was never counted when there is no count yet', () => {
    expect(earlierCash(closing({ last_count: null, unclosed_days: ['2026-12-13'], unclosed_older: { count: 0, oldest: null } }))).toEqual({
      lastCount: null,
    });
  });

  it('says nothing when every earlier day is closed', () => {
    expect(earlierCash(closing({ last_count: '2026-12-13', unclosed_older: { count: 0, oldest: null } }))).toBeNull();
  });

  it('says nothing on a database without the last count (before migration 157)', () => {
    expect(earlierCash(closing({ unclosed_days: ['2026-12-13'] }))).toBeNull();
    expect(earlierCash(undefined)).toBeNull();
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
