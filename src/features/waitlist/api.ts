/** The Waitlist (Release 7): who wants a day that is full, the times that fit them now, offering one and taking them off. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { DayPart } from '@/features/booking/waitlistApi';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

export interface Waiting {
  id: string;
  customer_id: string;
  customer_name: string;
  /** Null when there is none, or this login may not see it. */
  phone: string | null;
  /** The customer's language, when known. */
  language: string | null;
  service_ids: string[];
  option_ids: string[];
  pets: { name?: string }[] | null;
  services: string[];
  options: string[];
  employee_id: string | null;
  staff_name: string | null;
  day: BusinessDate;
  part: DayPart;
  note: string | null;
  status: 'waiting' | 'offered';
  source: 'page' | 'team';
  offered_at: string | null;
  offered_time: string | null;
  offered_by: string | null;
  created_at: string;
  /** A time is free for them now. */
  fits: boolean;
}

export const waitlistKey = (branchId: string) => ['waitlist', branchId] as const;

export function useWaitlistOpen(branchId: string) {
  return useQuery({
    queryKey: waitlistKey(branchId),
    queryFn: async (): Promise<Waiting[]> => {
      const { data, error } = await supabase.rpc('waitlist_open', { p_branch: branchId });
      if (error) throw error;
      return data as unknown as Waiting[];
    },
  });
}

/** The free times that fit one person on the list, in the part of the day they asked for. */
export function useWaitlistTimes(branchId: string, id: string | null) {
  return useQuery({
    enabled: id !== null,
    // Always asked again: a time offered on WhatsApp must still be free.
    staleTime: 0,
    queryKey: [...waitlistKey(branchId), 'times', id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('waitlist_free', { p_id: id! });
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useWaitlistWrite<I>(branchId: string, write: (input: I) => Promise<void>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: write, onSettled: () => client.invalidateQueries({ queryKey: waitlistKey(branchId) }) });
}

/** Records who offered which time; the message itself is sent from the salon's own WhatsApp. */
export const useOfferTime = (branchId: string) =>
  useWaitlistWrite(branchId, async ({ id, at }: { id: string; at: string }) => {
    const { error } = await supabase.rpc('waitlist_offer', { p_id: id, p_at: at });
    if (error) throw error;
  });

export const useRemoveWaiting = (branchId: string) =>
  useWaitlistWrite(branchId, async (id: string) => {
    const { error } = await supabase.rpc('waitlist_remove', { p_id: id });
    if (error) throw error;
  });

export interface AddWaiting {
  customer_id: string;
  service_ids: string[];
  option_ids: string[];
  employee_id: string | null;
  day: BusinessDate;
  part: DayPart;
  note: string | null;
  /** At a pet salon: the pet it is for. */
  pet_size?: string | null;
  pet_coat?: string | null;
  pet_name?: string;
}

export const useAddWaiting = (branchId: string) =>
  useWaitlistWrite(branchId, async (input: AddWaiting) => {
    const { error } = await supabase.rpc('waitlist_add', { p: asJson({ ...input, branch_id: branchId }) });
    if (error) throw error;
  });
