/** The salon's open days as its public pages name them. */
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
/** The week as people read it: Monday first. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** "Open Mon–Sat", "Open Mon, Tue, Thu–Sat", "Open every day" (0 = Sunday); null without days. */
export function openDaysText(days: number[] | null | undefined, t: (key: string, values?: Record<string, unknown>) => string): string | null {
  if (!days?.length) return null;
  if (WEEK.every((d) => days.includes(d))) return t('booking.everyDay');
  const runs: number[][] = [];
  for (const d of WEEK.filter((x) => days.includes(x))) {
    const last = runs[runs.length - 1];
    if (last && WEEK.indexOf(last[last.length - 1]!) === WEEK.indexOf(d) - 1) last.push(d);
    else runs.push([d]);
  }
  const name = (d: number) => t(`common.days.${DAY_KEYS[d]}`);
  const parts = runs.map((r) => (r.length >= 3 ? `${name(r[0]!)}–${name(r[r.length - 1]!)}` : r.map(name).join(', ')));
  return t('booking.openDays', { days: parts.join(', ') });
}

/**
 * The open days to name in public. All seven are on from the first day, so before the salon has set its hours "Open every
 * day" would only be a guess and nothing is said (A–Z check, 25 Dec 2026). A shorter week was chosen in setup or in
 * Branch Settings: that is always shown.
 */
export function shownOpenDays(salon: { open_days?: number[] | null; hours_set?: boolean }): number[] | null {
  const days = salon.open_days ?? null;
  return salon.hours_set === false && days && WEEK.every((d) => days.includes(d)) ? null : days;
}
