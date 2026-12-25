import { useMemo } from 'react';

import { useDates } from '@/lib/useDates';

/** Every time in the console is Dubai time (owner, 26 Dec 2026); the console's header says so once. */
export const CONSOLE_ZONE = 'Asia/Dubai';

/** A moment on that clock: "16 Nov 2026 · 11:20 PM", its day alone, or without the year. */
export function useConsoleTime() {
  const dates = useDates();
  return useMemo(
    () => ({
      at: (iso: string) => dates.at(iso, CONSOLE_ZONE, 'd MMM yyyy · HH:mm'),
      day: (iso: string) => dates.at(iso, CONSOLE_ZONE, 'd MMM yyyy'),
      short: (iso: string) => dates.at(iso, CONSOLE_ZONE, 'd MMM · HH:mm'),
    }),
    [dates],
  );
}
