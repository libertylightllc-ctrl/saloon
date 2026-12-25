/** The Daily Closing report's days, by the same rule as Home, the Control Summary and Cash Closing (closing_days). Pure. */
import type { TFunction } from 'i18next';

import type { ClosingRow } from './api';

/** Why a day without a close needs none, or null: it was sent, is still to be counted, or is today. */
export function quietDay(r: ClosingRow, today?: string): 'no_cash' | 'counted_with' | 'not_needed' | null {
  if (r.status !== 'open' && r.status !== 'draft') return null;
  if (r.day_state === 'no_cash' || r.day_state === 'counted_with' || r.day_state === 'not_needed') return r.day_state;
  // A day before today that is in no list: nothing was sold and no cash moved.
  return !r.day_state && today && r.business_date < today ? 'no_cash' : null;
}

export function closingDayStatus(r: ClosingRow, today: string | undefined, t: TFunction, day: (date: string, pattern: string) => string): string {
  const quiet = quietDay(r, today);
  return quiet
    ? t(`closing.day.${quiet}` as 'closing.day.counted_with', { date: r.counted_with ? day(r.counted_with, 'd MMM') : '' })
    : t(`reports.status.${r.status}` as 'reports.status.open');
}

/** For the CSV: "counted_with 2026-12-14", "no_cash", or the close's own status. */
export function closingDayCode(r: ClosingRow, today?: string): string {
  const quiet = quietDay(r, today);
  return quiet === 'counted_with' ? `counted_with ${r.counted_with ?? ''}`.trim() : (quiet ?? r.status);
}
