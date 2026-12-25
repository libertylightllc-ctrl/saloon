/** The bath and the groom of one pet (Release 6B): starting and finishing each part, changing the people, late baths. */
import { useMutation, useQuery } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { useShowAtOnce } from '@/features/queue/shownAtOnce';
import { asJson, supabase } from '@/lib/supabase';

import { useAfter } from './arrivalApi';

/** The groomer will be late for their next booking; nothing is moved by itself. */
export interface LateBath {
  id: string;
  pet: string | null;
  staff_name: string;
  groom_ends_at: string;
  next_id: string;
  next_at: string;
  next_customer: string | null;
  late_min: number;
}

export type PairStepInput =
  | { step: 'startBath'; id: string; employee_id?: string | null; let_in_reason?: string | null }
  | { step: 'startGroom'; id: string; employee_id?: string | null }
  | { step: 'bathFinished'; id: string };

/** Start Bath, Bath Finished or Start Groom; who and when are saved. Shown at once, put back when saving fails. */
export function usePairStep(branchId: string, businessId: string) {
  const show = useShowAtOnce(branchId);
  return useMutation({
    onMutate: ({ step, id }: PairStepInput) => show(id, step),
    mutationFn: async ({ step, ...p }: PairStepInput) => {
      const { error } =
        step === 'bathFinished'
          ? await supabase.rpc('end_pet_bath', { p_id: p.id })
          : await supabase.rpc(step === 'startBath' ? 'start_pet_bath' : 'start_pet_groom', { p: asJson(p) });
      if (error) throw error;
    },
    onError: (_error, _input, putBack) => putBack?.(),
    onSettled: useAfter(branchId, businessId),
  });
}

/** Who baths and who grooms a booked or waiting pet; no bather: one person does it all. */
export function useSetPeople(branchId: string, businessId: string) {
  return useMutation({
    mutationFn: async (input: { id: string; employee_id: string | null; bather_id: string | null }) => {
      const { error } = await supabase.rpc('set_booking_people', { p: asJson(input) });
      if (error) throw error;
    },
    onSuccess: useAfter(branchId, businessId),
  });
}

/** Who drives to a home visit, for all its pets. */
export function useSetVisitPerson(branchId: string, businessId: string) {
  return useMutation({
    mutationFn: async (input: { id: string; employeeId: string | null }) => {
      const { error } = await supabase.rpc('set_visit_person', { p_id: input.id, p_employee: input.employeeId as string });
      if (error) throw error;
    },
    onSuccess: useAfter(branchId, businessId),
  });
}

export function useLateBaths(branchId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: [...keys.appointments(branchId), 'late-baths'],
    // Being late grows with the clock, not only with a change.
    refetchInterval: 60_000,
    queryFn: async (): Promise<LateBath[]> => {
      const { data, error } = await supabase.rpc('late_baths', { p_branch: branchId });
      if (error) throw error;
      return data as unknown as LateBath[];
    },
  });
}
