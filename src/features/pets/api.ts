/**
 * Pets (Release 6): a Pet Parent's pets with their vaccinations, and the salon's pet settings. Every change goes through
 * a database function; the reads follow the same rules (a groomer sees only the pets of their own bookings).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { Tables } from '@/lib/database.types';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import { settingsInUse, type Coat, type Kind, type PetSettings, type Size, type Vaccination } from './petRules';

export type Pet = Pick<
  Tables<'pets'>,
  'id' | 'name' | 'breed' | 'weight_g' | 'born_on' | 'allergies' | 'warnings' | 'notes' | 'gone_at' | 'rebook_days'
> & { kind: Kind; size: Size | null; coat: Coat | null; vaccinations: Vaccination[] };

export function useCustomerPets(businessId: string, customerId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.pets(businessId), 'customer', customerId],
    queryFn: async (): Promise<Pet[]> => {
      const { data, error } = await supabase
        .from('pets')
        .select(
          'id, name, kind, breed, size, weight_g, coat, born_on, allergies, warnings, notes, gone_at, rebook_days, vaccinations:pet_vaccinations(id, name, given_on, expires_on, removed_at)',
        )
        .eq('customer_id', customerId)
        .is('vaccinations.removed_at', null)
        .order('created_at')
        .order('id');
      if (error) throw error;
      const pets = data as unknown as Pet[];
      // Those no longer with us last; each pet's vaccinations with the newest date first.
      return pets
        .map((p) => ({ ...p, vaccinations: [...p.vaccinations].sort((a, b) => b.expires_on.localeCompare(a.expires_on)) }))
        .sort((a, b) => Number(a.gone_at !== null) - Number(b.gone_at !== null));
    },
  });
}

export function usePetSettings(businessId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.pets(businessId), 'settings'],
    queryFn: async (): Promise<PetSettings> => {
      const { data, error } = await supabase
        .from('pet_settings')
        .select('small_max_g, medium_max_g, large_max_g, weight_unit, vaccination_block, required_dog, required_cat, vaccinations_chosen, rebook_days')
        .eq('business_id', businessId)
        .maybeSingle();
      if (error) throw error;
      return settingsInUse(data as PetSettings | null);
    },
  });
}

function useInvalidatePets(businessId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: keys.pets(businessId) });
}

export function useSavePetSettings(businessId: string) {
  const invalidate = useInvalidatePets(businessId);
  return useMutation({
    mutationFn: async (input: PetSettings) => {
      const { error } = await supabase.rpc('save_pet_settings', { p: asJson({ ...input, vaccinations_chosen: true, business_id: businessId }) });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export interface PetWork {
  pet_id: string;
  sale_id: string;
  business_date: BusinessDate;
  services: string[];
  staff_name: string | null;
}

/** What was done for each of a Pet Parent's pets, newest first (a groomer: their own work). */
export function usePetVisits(branchId: string, businessId: string, customerId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: [...keys.customers(businessId), 'pet-visits', branchId, customerId],
    queryFn: async (): Promise<PetWork[]> => {
      const { data, error } = await supabase.rpc('pet_visits', { p_branch: branchId, p_customer: customerId });
      if (error) throw error;
      return data as PetWork[];
    },
  });
}

export interface PetInput {
  id?: string;
  customer_id: string;
  name: string;
  kind: Kind;
  breed: string;
  size: Size | null;
  weight_g: number | null;
  coat: Coat | null;
  born_on: string;
  allergies: string;
  warnings: string[];
  notes: string;
  /** Days until it is due again; empty: the salon's usual time, 0: never. Not sent by a groomer. */
  rebook_days?: number | null;
}

export function useSavePet(businessId: string) {
  const invalidate = useInvalidatePets(businessId);
  return useMutation({
    mutationFn: async (input: PetInput) => {
      const { data, error } = await supabase.rpc('save_pet', { p: asJson(input) });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

/** "No longer with us": out of every list and reminder; the visits stay. Can be taken back. */
export function usePetGone(businessId: string) {
  const invalidate = useInvalidatePets(businessId);
  return useMutation({
    mutationFn: async (v: { id: string; gone: boolean }) => {
      const { error } = await supabase.rpc('pet_gone', { p_pet: v.id, p_gone: v.gone });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useSaveVaccination(businessId: string) {
  const invalidate = useInvalidatePets(businessId);
  return useMutation({
    mutationFn: async (input: { pet_id: string; name: string; given_on: string; expires_on: string }) => {
      const { error } = await supabase.rpc('save_vaccination', { p: asJson(input) });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useRemoveVaccination(businessId: string) {
  const invalidate = useInvalidatePets(businessId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('remove_vaccination', { p_id: id });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
