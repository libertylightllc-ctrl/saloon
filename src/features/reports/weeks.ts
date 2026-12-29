export interface MonthWeek {
  /** Days of the month, 1 to 31. */
  from: number;
  to: number;
  total: number;
}

/**
 * The month beside the one before (owner, 30 Dec 2026). A month still running is held against the same days of last month: 1 to 30
 * December against 1 to 30 November. Null when there were no sales then.
 */
export function againstLastMonth(
  days: readonly { date: string; sales_minor: number }[],
  before: readonly { date: string; sales_minor: number }[],
  /** Today, when the month is running. */
  today: string | null,
): { diff: number; upTo: number | null } | null {
  const upTo = today ? Number(today.slice(8, 10)) : null;
  const add = (rows: typeof days) => rows.reduce((n, d) => (upTo === null || Number(d.date.slice(8, 10)) <= upTo ? n + d.sales_minor : n), 0);
  const last = add(before);
  return last > 0 ? { diff: add(days) - last, upTo } : null;
}

/** A month's days in sevens from the 1st: 1–7, 8–14, 15–21, 22–28 and what is left. The parts add up to the month. */
export function weeksOf(days: readonly { date: string; sales_minor: number }[]): MonthWeek[] {
  const weeks: MonthWeek[] = [];
  for (const d of days) {
    const n = Number(d.date.slice(8, 10));
    const at = Math.floor((n - 1) / 7);
    const week = (weeks[at] ??= { from: n, to: n, total: 0 });
    week.from = Math.min(week.from, n);
    week.to = Math.max(week.to, n);
    week.total += d.sales_minor;
  }
  return weeks.filter(Boolean);
}
