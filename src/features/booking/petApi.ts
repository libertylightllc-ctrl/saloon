/** Online booking at a pet salon (Release 6): its times and booking for several pets, and the family's private link. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Place } from '@/features/home/homeBooking';
import { petPrice } from '@/features/pets/petBooking';
import type { Coat, Kind, PetSettings, Size } from '@/features/pets/petRules';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import { chosenIds } from '@/features/catalog/addOns';

import type { BookingPage, BookingService, BookInput } from './api';
import { PAGE } from './page';

/** What the page says about sizes and vaccinations. */
export type PetPageInfo = Omit<PetSettings, 'vaccination_block' | 'rebook_days'> & { bring_record: boolean };

export interface KnownPet {
  id: string;
  name: string;
  kind: Kind;
  breed: string | null;
  size: Size | null;
  coat: Coat | null;
}

/** One pet being booked: one the salon knows (petId, through the private link), or one typed here. */
export interface OnlinePet {
  key: string;
  petId: string | null;
  name: string;
  kind: Kind;
  breed: string;
  size: Size | null;
  coat: Coat | null;
  serviceIds: string[];
  /** Release 7: the add-ons chosen for those services. */
  addOnIds: string[];
}

/** The database takes up to 6 pets in a booking. */
export const MAX_PETS = 6;

export const newPet = (key: string): OnlinePet => ({ key, petId: null, name: '', kind: 'dog', breed: '', size: null, coat: null, serviceIds: [], addOnIds: [] });

export const knownPet = (p: KnownPet): OnlinePet => ({
  key: p.id,
  petId: p.id,
  name: p.name,
  kind: p.kind,
  breed: p.breed ?? '',
  size: p.size,
  coat: p.coat,
  serviceIds: [],
  addOnIds: [],
});

/** A service's price and minutes for this pet, as pet_price works them out. */
export const onlinePrice = (s: BookingService, pet: Pick<OnlinePet, 'size' | 'coat'>, place: Place = 'salon') =>
  petPrice(
    {
      price_minor: s.price_minor,
      duration_min: s.duration_min,
      home_price_minor: s.home_price_minor,
      home_duration_min: s.home_duration_min,
      buffer_min: 0,
      size_prices: s.sizes ?? [],
      coat_extras: s.coats ?? [],
    },
    pet.size,
    pet.coat,
    place,
  );

/** The pet with these services; the add-ons of one taken off go with it. */
export const withServices = (page: BookingPage, pet: OnlinePet, serviceIds: string[]): OnlinePet => ({
  ...pet,
  serviceIds,
  addOnIds: chosenIds(page.services.filter((s) => serviceIds.includes(s.id)), pet.addOnIds),
});

/** What is still missing for a pet before its times can be shown, then before it can be booked. */
export const sizeKnown = (p: OnlinePet) => p.kind !== 'dog' || p.size !== null;
export const timesReady = (pets: readonly OnlinePet[]) => pets.length > 0 && pets.every((p) => sizeKnown(p) && p.serviceIds.length > 0);
export const namesReady = (pets: readonly OnlinePet[]) => pets.every((p) => p.name.trim().length > 0);

/** The customer's own pets, only through their private link. */
export function useKnownPets(link: string | null) {
  return useQuery({
    enabled: link !== null,
    queryKey: ['public-pets', link],
    queryFn: async (): Promise<KnownPet[]> => {
      const { data, error } = await supabase.rpc('public_pets', { p_token: link! });
      if (error) throw error;
      return data as unknown as KnownPet[];
    },
  });
}

/** What the database needs to know of a pet for its time and price. */
export const visit = (p: OnlinePet) => ({ size: p.size, coat: p.coat, service_ids: p.serviceIds, ...(p.addOnIds.length ? { option_ids: p.addOnIds } : {}) });

export function usePetSlots(input: { slug: string; date: BusinessDate | null; how: 'after' | 'together'; employeeId: string | null; home: boolean; pets: OnlinePet[] }) {
  const pets = input.pets.map(visit);
  return useQuery({
    enabled: input.date !== null && timesReady(input.pets),
    queryKey: ['booking-slots', input.slug, 'pets', input.date, input.how, input.employeeId, input.home, JSON.stringify(pets)],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_pet_slots', {
        p: asJson({ slug: input.slug, date: input.date, how: input.how, employee_id: input.employeeId, home: input.home, pets }),
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useBookPets(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ pets, ...input }: {
      starts_at: string;
      how: 'after' | 'together';
      employee_id: string | null;
      name: string;
      phone: string;
      notes: string;
      language: string;
      link: string | null;
      pets: OnlinePet[];
      /** At the customer's address (Release 6B). */
      home?: BookInput['home'];
      policy?: string;
    }) => {
      const { data, error } = await supabase.rpc('public_book_pets', {
        p: asJson({
          slug,
          page: PAGE,
          ...input,
          pets: pets.map((p) => ({ ...visit(p), ...(p.petId ? { pet_id: p.petId } : { name: p.name.trim(), kind: p.kind, breed: p.breed.trim() }) })),
        }),
      });
      if (error) throw error;
      return data as unknown as { token: string };
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ['booking-slots', slug] });
      void client.invalidateQueries({ queryKey: ['booking-page', slug] });
    },
  });
}
