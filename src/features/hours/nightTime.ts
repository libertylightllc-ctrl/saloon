import { businessDate, type BusinessDate } from '@/lib/dates';

/** Whether a time offered for a business day falls after its midnight, and how to write it so its real day is clear. */
export function nightTime(at: string, day: BusinessDate, timeZone: string): { late: boolean; pattern: 'HH:mm' | 'EEE HH:mm' } {
  const late = businessDate(new Date(at), timeZone) !== day;
  return { late, pattern: late ? 'EEE HH:mm' : 'HH:mm' };
}
