export interface MonthWeek {
  /** Days of the month, 1 to 31. */
  from: number;
  to: number;
  total: number;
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
