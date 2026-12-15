import { clockPattern, clockText, setClockLanguage, setTwelveHourClock } from './clock';
import { formatAt } from './dates';

const N = '\u00A0'; // the no-break space between a time and AM / PM

describe('clock', () => {
  afterEach(() => {
    setTwelveHourClock(false);
    setClockLanguage(undefined);
  });

  it('keeps 24-hour times on a 24-hour device', () => {
    setTwelveHourClock(false);
    expect(clockPattern('d MMM · HH:mm')).toBe('d MMM · HH:mm');
    expect(clockText('21:30')).toBe('21:30');
    expect(clockText('9:05:00')).toBe('09:05');
  });

  it('writes 12-hour times on a 12-hour device', () => {
    setTwelveHourClock(true);
    expect(clockPattern('d MMM · HH:mm')).toBe(`d MMM · h:mm${N}a`);
    expect(clockText('21:30')).toBe(`9:30${N}PM`);
    expect(clockText('00:15')).toBe(`12:15${N}AM`);
    expect(clockText('12:00')).toBe(`12:00${N}PM`);
    expect(clockText('09:00:00')).toBe(`9:00${N}AM`);
  });

  it('writes AM / PM as Home does: ص / م in Arabic, Latin letters in Urdu and Hindi (owner, 16 Dec 2026)', () => {
    setTwelveHourClock(true);
    setClockLanguage('ar');
    expect(clockText('10:00')).toBe(`10:00${N}ص`);
    expect(clockText('16:30')).toBe(`4:30${N}م`);
    // Urdu is right to left: the time is kept left to right, so it reads "10:00 AM", never "AM 10:00".
    setClockLanguage('ur');
    expect(clockText('10:00')).toBe(`\u206610:00${N}AM\u2069`);
    expect(clockText('16:30')).toBe(`\u20664:30${N}PM\u2069`);
    setClockLanguage('hi');
    expect(clockText('16:30')).toBe(`4:30${N}PM`);
    expect(clockText('16:30', 'en')).toBe(`4:30${N}PM`);
    setTwelveHourClock(false);
    setClockLanguage('ur');
    expect(clockText('16:30')).toBe('16:30');
  });

  it('keeps an Urdu time in order inside a date line, and Hindi names with Latin AM / PM', () => {
    setTwelveHourClock(true);
    const at = '2026-12-17T07:00:00Z';
    expect(formatAt(at, 'Asia/Dubai', clockPattern('EEE d MMM · HH:mm'), 'ur')).toBe(`جمعرات 17 دسمبر · \u206611:00${N}AM\u2069`);
    expect(formatAt(at, 'Asia/Dubai', clockPattern('EEE d MMM · HH:mm'), 'hi')).toBe(`गुरु 17 दिस · 11:00${N}AM`);
    expect(formatAt(at, 'Asia/Dubai', clockPattern('EEE d MMM · HH:mm'), 'ar')).toBe(`الخميس 17 ديسمبر · 11:00${N}ص`);
  });

  it('leaves anything that is not a time alone', () => {
    setTwelveHourClock(true);
    expect(clockText('—')).toBe('—');
  });
});
