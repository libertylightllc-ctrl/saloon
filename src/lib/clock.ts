/**
 * 12- or 24-hour times, as each person's own phone or computer is set (owner, 2026-10-05: "where ever they login as per
 * location"). Times stay in the branch's time zone — only how they are written follows the device. Stored times
 * ("21:30" in rosters, slots and typed inputs) keep the 24-hour form; only what is shown changes.
 */
import { getCalendars } from 'expo-localization';
import { Platform } from 'react-native';

import { formatTimeOfDay } from './dates';

function detect(): boolean {
  try {
    if (Platform.OS !== 'web') {
      const uses24 = getCalendars()[0]?.uses24hourClock;
      if (typeof uses24 === 'boolean') return !uses24;
    }
    // The browser's own language and region (en-US → 9:30 PM, en-GB → 21:30).
    const cycle = new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
    return cycle === 'h12' || cycle === 'h11';
  } catch {
    return false;
  }
}

let twelveHour = detect();

export function uses12HourClock(): boolean {
  return twelveHour;
}

/** For tests. */
export function setTwelveHourClock(value: boolean): void {
  twelveHour = value;
}

// The app's language, kept up to date by i18n: times are written in its words, as Home writes them.
let clockLanguage: string | undefined;

export function setClockLanguage(language: string | undefined): void {
  clockLanguage = language;
}

/** A date-fns pattern in the person's clock: "d MMM · HH:mm" → "d MMM · h:mm a" on a 12-hour device. */
export function clockPattern(pattern: string): string {
  return twelveHour ? pattern.replace(/HH:mm/g, 'h:mm a') : pattern;
}

/**
 * A stored time of day ("21:30", "09:00:00") in the person's clock, in the app language's words as on Home:
 * "9:30 PM", "9:30 م" (Arabic), "9:30 بعد دوپہر" (Urdu). A two-word day period never breaks across lines.
 */
export function clockText(time: string, language: string | undefined = clockLanguage): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m) return time;
  if (!twelveHour) return `${m[1]!.padStart(2, '0')}:${m[2]}`;
  const [clock, ...period] = formatTimeOfDay(Number(m[1]), Number(m[2]), 'h:mm a', language).split(' ');
  return period.length ? `${clock} ${period.join('\u00A0')}` : clock!;
}
