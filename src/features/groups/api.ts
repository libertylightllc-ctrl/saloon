/** Group Bookings (Release 7 A-2): the times that fit every guest, saving them together (all, or none), and who is in a group. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { DepositMethod } from '@/features/queue/DepositFields';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { GuestHow, GuestInput } from './guests';

export interface GroupAsk {
  how: GuestHow;
  guests: GuestInput[];
}
/** The times hang on what each guest has and with whom, not on their names. */
export const withoutNames = (ask: GroupAsk) => ({ how: ask.how, guests: ask.guests.map(({ service_ids, option_ids, employee_id }) => ({ service_ids, option_ids, employee_id })) });

export function useGuestTimes(branchId: string, date: BusinessDate, ask: GroupAsk, enabled: boolean) {
  const wanted = withoutNames(ask);
  return useQuery({
    enabled,
    // Under 'slots', so a booking, leave or changed hours refresh these too.
    queryKey: ['slots', branchId, 'guests', date, wanted],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('guest_booking_times', { p: asJson({ branch_id: branchId, date, ...wanted }) });
      if (error) throw error;
      return data.map((s) => ({ ...s, available: true }));
    },
  });
}

export interface GuestGroupInput extends GroupAsk {
  customer_id: string;
  scheduled_at: string;
  notes: string | null;
  deposit_minor: number;
  deposit_method: DepositMethod | null;
}

export function useSaveGuests(branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: GuestGroupInput) => {
      const { data, error } = await supabase.rpc('save_guest_group', { p: asJson({ ...input, branch_id: branchId }) });
      if (error) throw error;
      return data as unknown as { group_id: string; ids: string[] };
    },
    // Saved, or refused because the time was just taken: either way the free times are out of date.
    onSettled: () => {
      for (const queryKey of [keys.appointments(branchId), keys.dashboard(branchId), ['slots', branchId]]) void client.invalidateQueries({ queryKey });
    },
  });
}

export interface GroupGuest {
  id: string;
  name: string;
  status: 'booked' | 'waiting' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
  scheduled_at: string;
  staff_name: string | null;
}
export interface GuestGroup {
  /** Who booked: the only customer of the group. */
  customer_id: string | null;
  customer_name: string | null;
  how: GuestHow;
  guests: GroupGuest[];
}

/** Who booked, and everyone in the group. A stylist reads only the groups they work in. */
export function useGuestGroup(branchId: string, groupId: string | null | undefined) {
  return useQuery({
    enabled: Boolean(groupId),
    queryKey: [...keys.appointments(branchId), 'guests', groupId],
    queryFn: async (): Promise<GuestGroup> => {
      const { data, error } = await supabase.rpc('guest_group', { p_group: groupId! });
      if (error) throw error;
      return data as unknown as GuestGroup;
    },
  });
}
