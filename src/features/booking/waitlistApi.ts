/** Join The Waitlist on a salon's booking page (Release 7): for a day with no free time, and leaving it again. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import { PAGE } from './page';
import type { visit } from './petApi';

export const DAY_PARTS = ['any', 'morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];

export interface JoinInput {
  service_ids?: string[];
  option_ids?: string[];
  pets?: (ReturnType<typeof visit> & { name: string })[];
  employee_id: string | null;
  day: BusinessDate;
  name: string;
  phone: string;
  language: string;
}

/** `full`: the salon has a waitlist and the day chosen has no time for this visit. */
export function useWaitlist(slug: string, full: boolean, day: BusinessDate | null) {
  const [part, setPart] = useState<DayPart>('any');
  const [joined, setJoined] = useState<{ token: string; day: BusinessDate } | null>(null);
  const join = useMutation({
    mutationFn: async (input: JoinInput) => {
      const { data, error } = await supabase.rpc('public_waitlist_join', { p: asJson({ slug, page: PAGE, part, ...input }) });
      if (error) throw error;
      return data as unknown as { token: string; day: BusinessDate };
    },
    onSuccess: setJoined,
  });
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('public_waitlist_leave', { p_token: joined!.token });
      if (error) throw error;
    },
    onSuccess: () => setJoined(null),
  });
  return { part, setPart, joined, join, leave, offered: full && day !== null && joined?.day !== day };
}
export type WaitlistState = ReturnType<typeof useWaitlist>;
