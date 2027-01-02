/** Repeat Bookings (Release 7 A-2): every date before anything is saved, saving them together, and cancelling the rest. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { NewAppointment } from '@/features/queue/api';
import type { DepositMethod } from '@/features/queue/DepositFields';
import { useShowStopped } from '@/features/queue/shownAtOnce';
import { cancelError } from '@/lib/errors';
import { asJson, supabase } from '@/lib/supabase';

import type { PlannedDate } from './dates';

/** A booking as create_appointment takes it. */
export type RepeatOf = Omit<NewAppointment, 'kind' | 'scheduled_at' | 'deposit_minor' | 'deposit_method' | 'notes'> & {
  pet_id?: string;
  pet_coat?: string | null;
  one_person?: boolean;
};
export interface RepeatAsk {
  booking: RepeatOf;
  scheduled_at: string;
  every_weeks: number;
  visits: number;
}

export function useRepeatDates(branchId: string, ask: RepeatAsk | null) {
  return useQuery({
    enabled: ask !== null,
    // Under 'slots', so a booking, leave or changed hours refresh these too.
    queryKey: ['slots', branchId, 'repeat', ask],
    queryFn: async (): Promise<PlannedDate[]> => {
      const { booking, ...when } = ask!;
      const { data, error } = await supabase.rpc('repeat_dates', { p: asJson({ ...booking, ...when, branch_id: branchId }) });
      if (error) throw error;
      return data as unknown as PlannedDate[];
    },
  });
}

export interface RepeatInput {
  booking: RepeatOf;
  every_weeks: number;
  dates: string[];
  notes: string | null;
  /** One deposit, on the first visit. */
  deposit_minor: number;
  deposit_method: DepositMethod | null;
}

export function useSaveRepeat(branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ booking, ...rest }: RepeatInput) => {
      const { data, error } = await supabase.rpc('save_repeat', { p: asJson({ ...booking, ...rest, kind: 'booking', branch_id: branchId }) });
      if (error) throw error;
      return data as unknown as { series_id: string; ids: string[] };
    },
    // Saved, or refused because a time was just taken: either way the free times are out of date.
    onSettled: () => {
      for (const queryKey of [keys.appointments(branchId), keys.dashboard(branchId), keys.homeVisits(branchId), ['slots', branchId]]) void client.invalidateQueries({ queryKey });
    },
  });
}

/** Cancel This And All After It. */
export function useCancelSeries(branchId: string) {
  const client = useQueryClient();
  const stopped = useShowStopped(branchId);
  return useMutation({
    mutationFn: async ({ id, reason, by }: { id: string; reason: string; by?: 'customer' | 'salon' }) => {
      const { data, error } = await supabase.rpc('cancel_series', { p_id: id, p_reason: reason, p_by: by });
      if (error) throw cancelError(error);
      return data as unknown as { cancelled: number; deposit: 'refund' | 'forfeit' | 'none' };
    },
    // The one it was asked for; the later ones with the list that is read again.
    onSuccess: ({ deposit }, { id }) => stopped({ id }, 'cancelled', deposit),
    onSettled: () => {
      for (const queryKey of [keys.appointments(branchId), keys.dashboard(branchId), ['slots', branchId]]) void client.invalidateQueries({ queryKey });
    },
  });
}
