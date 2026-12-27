/** Booking Rules of a branch (Release 7). No row: the booking page works as it always has. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Tables } from '@/lib/database.types';
import { asJson, supabase } from '@/lib/supabase';

export type BookingRules = Pick<Tables<'booking_rules'>, 'min_notice_min' | 'days_ahead' | 'approve_first' | 'answer_hours' | 'waitlist_on' | 'groups_on' | 'policy_on'> & {
  /** Release 7 C-1: the cancellation policy that counts now, by language. */
  policy: Partial<Record<string, string>>;
};

/** What a branch without rules of its own does: 30 minutes' notice, up to 30 days ahead, booked at once. */
export const DEFAULT_RULES: BookingRules = { min_notice_min: 30, days_ahead: 30, approve_first: false, answer_hours: 12, waitlist_on: false, groups_on: false, policy_on: false, policy: {} };

export const bookingRulesKey = (branchId: string) => ['booking-rules', branchId] as const;

export function useBookingRules(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: bookingRulesKey(branchId),
    queryFn: async (): Promise<BookingRules | null> => {
      const [rules, words] = await Promise.all([
        supabase
          .from('booking_rules')
          .select('min_notice_min, days_ahead, approve_first, answer_hours, waitlist_on, groups_on, policy_on')
          .eq('branch_id', branchId)
          .maybeSingle(),
        supabase.from('booking_policies').select('language, words').eq('branch_id', branchId).eq('active', true),
      ]);
      if (rules.error) throw rules.error;
      if (words.error) throw words.error;
      return rules.data && { ...rules.data, policy: Object.fromEntries(words.data.map((p) => [p.language, p.words])) };
    },
  });
}

export function useSaveBookingRules(branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (rules: BookingRules) => {
      const { error } = await supabase.rpc('save_booking_rules', { p_branch: branchId, p: asJson(rules) });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: bookingRulesKey(branchId) }),
  });
}

/** The choices offered, with the one saved added when it is another. */
export const withSaved = (choices: readonly number[], saved: number) => (choices.includes(saved) ? [...choices] : [...choices, saved].sort((a, b) => a - b));
