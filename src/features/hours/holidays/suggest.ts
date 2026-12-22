/**
 * Suggested holidays for a country, from the lists in this folder (load.ts; no service and no key). Days that depend on the moon are marked as estimated. Ramadan comes from the device's own Umm al-Qura calendar.
 */
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';

import type { HolidayNames } from '../api';

const LANGUAGES = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;

export interface SuggestedHoliday {
  key: string;
  names: HolidayNames;
  from: BusinessDate;
  to: BusinessDate;
  estimated: boolean;
  /** The same date every year, so it can repeat. */
  fixed: boolean;
}

export type Row = readonly [string, string, number, number];

/** Not public holidays, but days many salons change their hours; offered where the main day is a holiday. */
const EVES: { key: string; day: string; beside: string }[] = [
  { key: 'christmas_eve', day: '12-24', beside: 'christmas_day' },
  { key: 'new_years_eve', day: '12-31', beside: 'new_years_day' },
];

const LAST_YEAR = 2031;

export const RAMADAN_NAMES: HolidayNames = { en: 'Ramadan', ar: 'رمضان', hi: 'रमज़ान', ur: 'رمضان', es: 'Ramadán', fr: 'Ramadan', pt: 'Ramadã' };

export function namesOf(key: string, names: Record<string, readonly string[]>): HolidayNames {
  const known = names[key];
  // A local holiday of a country outside the translated list has its English name only.
  return known ? Object.fromEntries(LANGUAGES.map((l, i) => [l, known[i]])) : { en: key };
}

/** The holidays from today to a year ahead, soonest first. */
export function suggestHolidays(rows: readonly Row[], names: Record<string, readonly string[]>, today: BusinessDate): SuggestedHoliday[] {
  const until = shiftBusinessDate(today, 366);
  const years = Array.from({ length: LAST_YEAR - 2027 + 1 }, (_, i) => 2027 + i);
  const all: Row[] = [...rows];
  for (const eve of EVES) {
    if (!rows.some((r) => r[1] === eve.beside) || rows.some((r) => r[1] === eve.key)) continue;
    for (const year of [2026, ...years]) all.push([`${year}-${eve.day}`, eve.key, 1, 0]);
  }
  return all
    .map(([from, key, days, estimated]) => ({
      key,
      names: namesOf(key, names),
      from,
      to: shiftBusinessDate(from, days - 1),
      estimated: estimated === 1,
      fixed: estimated === 0 && days === 1 && years.every((y) => all.some((r) => r[1] === key && r[0] === `${y}${from.slice(4)}`)),
    }))
    .filter((h) => h.to >= today && h.from <= until)
    .sort((a, b) => a.from.localeCompare(b.from) || a.key.localeCompare(b.key));
}

/** The next Ramadan (or the one running), from the Umm al-Qura calendar; null when the device has none. */
export function nextRamadan(today: BusinessDate): { from: BusinessDate; to: BusinessDate } | null {
  let month: Intl.DateTimeFormat;
  try {
    month = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric', timeZone: 'UTC' });
    if (month.resolvedOptions().calendar !== 'islamic-umalqura') return null;
  } catch {
    return null;
  }
  const isRamadan = (d: BusinessDate) => Number.parseInt(month.format(new Date(`${d}T12:00:00Z`)), 10) === 9;
  let from: BusinessDate | null = null;
  // Starting 30 days back finds a Ramadan already running from its first day.
  for (let n = -30; n <= 390; n += 1) {
    const day = shiftBusinessDate(today, n);
    if (isRamadan(day)) from ??= day;
    else if (from) {
      const to = shiftBusinessDate(day, -1);
      if (to >= today) return { from, to };
      from = null;
    }
  }
  return null;
}
