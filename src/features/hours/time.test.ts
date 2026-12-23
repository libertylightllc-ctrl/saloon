import { setTwelveHourClock } from '@/lib/clock';

import { minutesPastMidnight, rangesText, suggestedDayEnd, toRanges } from './time';

describe('hours over midnight', () => {
  it('puts an end at or before its start after midnight', () => {
    expect(toRanges([[1200, 120]])).toEqual([[1200, 1560]]);
    expect(toRanges([[1200, 0]])).toEqual([[1200, 1440]]);
    expect(toRanges([[600, 1080]])).toEqual([[600, 1080]]);
  });

  it('keeps ranges in the order they were picked', () => {
    expect(toRanges([[600, 780], [1200, 120]])).toEqual([[600, 780], [1200, 1560]]);
    expect(toRanges([[1200, 60], [90, 180]])).toEqual([[1200, 1500], [1530, 1620]]);
  });

  it('refuses hours that do not fit in one business day', () => {
    expect(toRanges([[1200, 420]])).toBeNull();
    expect(toRanges([[600, 600]])).toBeNull();
    expect(toRanges([[600, 780], [720, 900]])).toBeNull();
    expect(toRanges([])).toBeNull();
  });

  it('offers 4 AM for a night, later only when needed, nothing when the branch day is long enough', () => {
    expect(minutesPastMidnight([[1200, 1560]], null)).toBe(120);
    expect(suggestedDayEnd(120, 0)).toBe(240);
    expect(suggestedDayEnd(290, 0)).toBe(300);
    expect(suggestedDayEnd(120, 240)).toBe(0);
    expect(suggestedDayEnd(0, 0)).toBe(0);
  });

  it('keeps a pair of times on one line, and left to right when it has no Arabic letter', () => {
    setTwelveHourClock(true);
    expect(rangesText([[1200, 1560]], 'ur')).toMatch(/^\u2066.*8:00.*\u2060.*2:00.*\u2069$/);
    expect(rangesText([[1200, 1560]], 'ar')).toMatch(/^8:00\u00a0م.*2:00\u00a0ص$/);
    setTwelveHourClock(false);
    expect(rangesText([[1200, 1560]], 'ar')).toMatch(/^\u2066.*20:00.*02:00.*\u2069$/);
    setTwelveHourClock(true);
    expect(rangesText([[1200, 1560]], 'ur')).not.toContain(' ');
  });

  it('writes them in the person clock', () => {
    setTwelveHourClock(true);
    expect(rangesText([[1200, 1560]], 'en')).toBe('8:00\u00a0PM\u00a0–\u2060\u00a02:00\u00a0AM');
    setTwelveHourClock(false);
    expect(rangesText([[600, 720], [1200, 1560]], 'en')).toBe('10:00\u00a0–\u2060\u00a012:00, 20:00\u00a0–\u2060\u00a002:00');
    expect(rangesText([[600, 720], [1200, 1560]], 'ar')).toContain('، ');
  });
});
