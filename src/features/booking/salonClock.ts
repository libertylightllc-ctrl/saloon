import { zoneOffset } from '@/lib/zoneNames';

/** This phone's own time zone; null when it does not say. */
function phoneZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Whether this phone's clock differs from the salon's at that time (another name for the same time does not count). */
export function otherClock(salonZone: string, at: Date, phone: string | null = phoneZone()): boolean {
  if (!phone) return false;
  const [theirs, own] = [zoneOffset(salonZone, at), zoneOffset(phone, at)];
  return theirs !== null && own !== null && theirs !== own;
}
