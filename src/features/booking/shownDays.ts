/** How many days show before More Days. */
export const FIRST_DAYS = 7;

/** The first seven, or all of them after More Days, also when a later one is already chosen. */
export function shownDays<T>(days: readonly T[], value: T | null, all: boolean): { shown: readonly T[]; more: boolean } {
  const open = all || (value !== null && days.indexOf(value) >= FIRST_DAYS) || days.length <= FIRST_DAYS + 1;
  return open ? { shown: days, more: false } : { shown: days.slice(0, FIRST_DAYS), more: true };
}
