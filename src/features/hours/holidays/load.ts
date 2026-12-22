/** A country's holidays, fetched only when Suggested Holidays opens: the lists are large and most visits never need them. */
import type { Row } from './suggest';

export async function loadHolidays(country: string): Promise<{ rows: readonly Row[]; names: Record<string, readonly string[]> }> {
  const { HOLIDAY_DATES, HOLIDAY_NAMES } = await import('./data');
  const rows = HOLIDAY_DATES[country] ?? (await import('./more')).MORE_DATES[country] ?? [];
  return { rows, names: HOLIDAY_NAMES };
}
