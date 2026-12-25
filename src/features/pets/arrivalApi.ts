/** A pet's day at the salon (Release 6): arriving with the others of its group, ready for pick-up, picked up; moving all. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { invalidateBookingLists, messageKey } from '@/features/queue/messageApi';
import { useShowAtOnce } from '@/features/queue/shownAtOnce';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { Coat, Size } from './petRules';

export interface Arrival {
  id: string;
  pet_id: string;
  pet_size: Size | null;
  pet_coat: Coat | null;
}

/** The booked visits that arrive together: this one, and the others of its group on the same day. */
export function useArrivals(item: { id: string; branch_id: string; group_id: string | null; business_date: string }) {
  return useQuery({
    queryKey: [...keys.appointments(item.branch_id), 'arrival', item.id],
    queryFn: async (): Promise<Arrival[]> => {
      const all = supabase.from('appointments').select('id, pet_id, pet_size, pet_coat').eq('status', 'booked').not('pet_id', 'is', null);
      const { data, error } = await (
        item.group_id ? all.eq('group_id', item.group_id).eq('business_date', item.business_date) : all.eq('id', item.id)
      ).order('scheduled_at').order('id');
      if (error) throw error;
      return data as Arrival[];
    },
  });
}

export function useSizePreview(id: string, size: Size | null, coat: Coat | null, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['pet-size-preview', id, size, coat],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('pet_size_preview', { p_id: id, p_size: size as string, p_coat: coat as string });
      if (error) throw error;
      return data as unknown as { price_before: number; price_after: number; minutes_before: number; minutes_after: number; late: boolean };
    },
  });
}

export interface CheckInItem {
  id: string;
  size: Size | null;
  coat: Coat | null;
  weight_g: number | null;
  keep_price: boolean;
}

/** What changes with any step of a pet's day. */
export function useAfter(branchId: string, businessId: string) {
  const qc = useQueryClient();
  return () => {
    invalidateBookingLists(qc, branchId);
    void qc.invalidateQueries({ queryKey: keys.dashboard(branchId) });
    void qc.invalidateQueries({ queryKey: keys.pets(businessId) });
    void qc.invalidateQueries({ queryKey: ['slots', branchId] });
  };
}

export function useCheckInPets(branchId: string, businessId: string) {
  const after = useAfter(branchId, businessId);
  const show = useShowAtOnce(branchId);
  return useMutation({
    mutationFn: async (input: { items: CheckInItem[]; let_in_reason: string | null }) => {
      const { error } = await supabase.rpc('check_in_pets', { p: asJson(input) });
      if (error) throw error;
    },
    // Saved: the list shows it before it is read again.
    onSuccess: async (_d, { items }) => {
      for (const { id } of items) await show(id, 'checkIn');
      after();
    },
  });
}

/** Start, with who grooms when nobody was picked, and a manager's reason when a vaccination would stop the pet. */
export function useStartPetVisit(branchId: string, businessId: string) {
  const after = useAfter(branchId, businessId);
  const show = useShowAtOnce(branchId);
  return useMutation({
    mutationFn: async (input: { id: string; employee_id: string | null; let_in_reason: string | null }) => {
      const { error } = await supabase.rpc('start_pet_visit', { p: asJson(input) });
      if (error) throw error;
    },
    onSuccess: async (_d, { id }) => {
      await show(id, 'start');
      after();
    },
  });
}

/** One step for every pet of the booking it fits: those being groomed are ready, those ready are picked up. */
export function useGroupStep(branchId: string, businessId: string) {
  const qc = useQueryClient();
  const after = useAfter(branchId, businessId);
  return useMutation({
    mutationFn: async ({ id, step }: { id: string; step: 'ready' | 'pickedUp' }): Promise<string[]> => {
      const { data, error } = await supabase.rpc('pet_group_step', { p_id: id, p_step: step });
      if (error) throw error;
      return (data as unknown as (string | null)[]).filter((n): n is string => Boolean(n));
    },
    onSuccess: (_d, { id }) => {
      after();
      void qc.invalidateQueries({ queryKey: messageKey(id) });
    },
  });
}

/** Ready For Pick-up and Picked Up for one pet; both can be taken back. */
export function usePetStep(branchId: string, businessId: string) {
  const qc = useQueryClient();
  const after = useAfter(branchId, businessId);
  return useMutation({
    mutationFn: async ({ id, step, undo = false }: { id: string; step: 'ready' | 'pickedUp'; undo?: boolean }) => {
      const args = { p_id: id, p_undo: undo };
      const { error } = step === 'ready' ? await supabase.rpc('pet_ready', args) : await supabase.rpc('pet_picked_up', args);
      if (error) throw error;
    },
    onSuccess: (_d, { id }) => {
      after();
      void qc.invalidateQueries({ queryKey: messageKey(id) });
    },
  });
}

export function useGroupMoveTimes(groupId: string, date: BusinessDate, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: ['move-slots', 'group', groupId, date],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('group_move_times', { p_group: groupId, p_date: date });
      if (error) throw error;
      return data.map((s) => ({ ...s, available: true }));
    },
  });
}

export function useMoveGroup(branchId: string, businessId: string) {
  const qc = useQueryClient();
  const after = useAfter(branchId, businessId);
  return useMutation({
    mutationFn: async ({ groupId, at }: { groupId: string; at: string }) => {
      const { error } = await supabase.rpc('move_group', { p_group: groupId, p_at: at });
      if (error) throw error;
    },
    // Moved, or refused because the time was just taken: either way the lists and free times are out of date.
    onSettled: () => {
      after();
      void qc.invalidateQueries({ queryKey: ['move-slots'] });
      void qc.invalidateQueries({ queryKey: ['booking-message'] });
    },
  });
}
