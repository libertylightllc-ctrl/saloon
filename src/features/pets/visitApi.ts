/** Booking pets (Release 6): the free times that fit all of them, and saving them together (all, or none). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { How } from './petBooking';
import type { Size } from './petRules';

export function usePetTimes(branchId: string, v: { date: BusinessDate; how: How; lengths: number[]; staff: (string | null)[] }, enabled: boolean) {
  return useQuery({
    enabled: enabled && v.lengths.length > 0,
    // Under 'slots', so a booking, leave or changed hours refresh these too.
    queryKey: ['slots', branchId, 'pets', v],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('group_free_times', {
        p_branch: branchId,
        p_date: v.date,
        p_how: v.how,
        p_lengths: v.lengths,
        p_staff: v.staff as string[],
      });
      if (error) throw error;
      return data.map((s) => ({ ...s, available: true }));
    },
  });
}

export interface PetVisitInput {
  kind: 'walk_in' | 'booking';
  customer_id: string;
  how: How;
  scheduled_at: string | null;
  deposit_minor: number;
  deposit_method: 'cash' | 'card' | 'wallet' | null;
  let_in_reason: string | null;
  pets: { pet_id: string; pet_size: Size | null; service_ids: string[]; employee_id: string | null; notes: string | null }[];
}

export function useSavePetVisit(branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: PetVisitInput) => {
      const { data, error } = await supabase.rpc('save_group_booking', { p: asJson({ ...input, branch_id: branchId }) });
      if (error) throw error;
      return data as unknown as { group_id: string | null; ids: string[] };
    },
    onSuccess: () => {
      for (const queryKey of [keys.appointments(branchId), keys.dashboard(branchId), ['slots', branchId]]) void client.invalidateQueries({ queryKey });
    },
  });
}
