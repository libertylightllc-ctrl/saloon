/**
 * Booking pets (Release 6): the free times that fit all of them, with who would bath and who would groom (Release 6B), and
 * saving them together (all, or none).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { HomeBookingInput } from '@/features/home/api';
import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { SlotPerson } from './pair';
import type { How } from './petBooking';
import type { Coat, Size } from './petRules';

/** One pet as pet_booking_times and save_group_booking take it. */
export interface PetWanted {
  pet_id: string;
  pet_size: Size | null;
  service_ids: string[];
  /** Only when some are chosen (Release 7). */
  option_ids?: string[];
  employee_id: string | null;
  bather_id?: string;
  one_person?: boolean;
}

export interface PetSlot {
  slot: string;
  starts_at: string;
  available: boolean;
  /** Who each pet would get, in order; null when nothing is shared. */
  people: SlotPerson[] | null;
}

export function usePetTimes(
  branchId: string,
  v: { date: BusinessDate; how: How; pets: (PetWanted & { pet_coat: Coat | null })[]; home: { travel_min: number } | null },
  enabled: boolean,
) {
  return useQuery({
    enabled: enabled && v.pets.length > 0,
    // Under 'slots', so a booking, leave or changed hours refresh these too.
    queryKey: ['slots', branchId, 'pets', v],
    queryFn: async (): Promise<PetSlot[]> => {
      const { data, error } = await supabase.rpc('pet_booking_times', {
        p: asJson({ branch_id: branchId, date: v.date, how: v.how, pets: v.pets, ...(v.home ? { home: true, travel_min: v.home.travel_min } : {}) }),
      });
      if (error) throw error;
      return data.map((s) => ({ ...s, available: true, people: (s.people ?? null) as unknown as SlotPerson[] | null }));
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
  pets: (PetWanted & { notes: string | null })[];
  /** One visit to the customer's home for all the pets (Release 6B). */
  home?: HomeBookingInput;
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
      for (const queryKey of [keys.appointments(branchId), keys.dashboard(branchId), keys.homeVisits(branchId), ['slots', branchId]]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}
