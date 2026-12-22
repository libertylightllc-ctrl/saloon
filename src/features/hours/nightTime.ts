import { businessDate, type BusinessDate } from '@/lib/dates';

/** Whether a time offered for a business day falls after its midnight: its button then names its real day. */
export function nightTime(at: string, day: BusinessDate, timeZone: string): boolean {
  return businessDate(new Date(at), timeZone) !== day;
}
