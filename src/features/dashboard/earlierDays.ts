import type { Dashboard } from './api';

/**
 * Home's expected cash is the drawer's running total, reset only when a count is approved, so it carries every earlier
 * day that cash moved on since then (the owner's answers to the A-to-Z report, 14 Dec 2026). When it does, the card says
 * so and names the day of the last approved count. Null when it carries no such day, and when the database is older
 * than migration 157, so the card says nothing it cannot back.
 */
export function earlierCash(closing: Dashboard['closing']): { lastCount: string | null } | null {
  if (closing?.earlier_cash !== true) return null;
  return { lastCount: closing.last_count ?? null };
}

/**
 * The pattern for a business date on Home: "Sat 3 Oct" (or `base`, such as a language's own pattern), with the year
 * when it is not today's year.
 */
export function dayPattern(day: string, today: string, base = 'EEE d MMM'): string {
  return day.slice(0, 4) === today.slice(0, 4) ? base : `${base} yyyy`;
}

/** The days older than the last week that were never closed, as one Home alert: the oldest, and how many more. */
export function olderUnclosed(closing: Dashboard['closing']): { oldest: string; more: number } | null {
  const older = closing?.unclosed_older;
  if (!older || older.count < 1 || !older.oldest) return null;
  return { oldest: older.oldest, more: older.count - 1 };
}
