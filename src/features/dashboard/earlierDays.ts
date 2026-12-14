import type { Dashboard } from './api';

/**
 * Home's expected cash is the drawer's running total since the last count, so it carries every earlier day that was
 * never closed (Arafath's answers to the A-to-Z report, 14 Dec 2026). When it does, the card says so and names the day
 * of the last count. Null when it carries no such day, and when the database is older than migration 157 (no
 * last_count), so the card says nothing it cannot back.
 */
export function earlierCash(closing: Dashboard['closing']): { lastCount: string | null } | null {
  if (!closing || closing.last_count === undefined) return null;
  const open = closing.unclosed_days.length + (closing.unclosed_older?.count ?? 0);
  return open > 0 ? { lastCount: closing.last_count } : null;
}

/** The pattern for a business date on Home: "Sat 3 Oct", with the year when it is not today's year. */
export function dayPattern(day: string, today: string): string {
  return day.slice(0, 4) === today.slice(0, 4) ? 'EEE d MMM' : 'EEE d MMM yyyy';
}

/** The days older than the last week that were never closed, as one Home alert: the oldest, and how many more. */
export function olderUnclosed(closing: Dashboard['closing']): { oldest: string; more: number } | null {
  const older = closing?.unclosed_older;
  if (!older || older.count < 1 || !older.oldest) return null;
  return { oldest: older.oldest, more: older.count - 1 };
}
