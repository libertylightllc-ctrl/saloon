import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';

/** The next free half-hours of a day, at most six: what an empty day offers to tap. */
export function freeTimes<S extends { slot: string; starts_at: string; available: boolean }>(slots: readonly S[], now: Date, most = 6): S[] {
  return slots.filter((s) => s.available && /:(00|30)/.test(s.slot) && new Date(s.starts_at).getTime() > now.getTime()).slice(0, most);
}

/** The seven days a strip shows around a day: two before today and four after, or the same step of seven further on or back. */
export function stripStart(date: BusinessDate, today: BusinessDate): BusinessDate {
  const base = shiftBusinessDate(today, -2);
  const days = Math.round((Date.parse(date) - Date.parse(base)) / 86_400_000);
  return shiftBusinessDate(base, Math.floor(days / 7) * 7);
}
