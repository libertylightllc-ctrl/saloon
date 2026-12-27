import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { Tables } from '@/lib/database.types';
import { asJson, supabase } from '@/lib/supabase';

import { groupsOnOffer, type AddOnGroup } from './addOns';
import type { FreeTimeDraft } from './freeTime';
import type { StaffPrice } from './staffPrices';

export type Category = Tables<'service_categories'>;
export type InventoryItem = Pick<Tables<'inventory_items'>, 'id' | 'name' | 'unit' | 'pack_size'>;
export interface RecipeLine {
  item_id: string;
  qty: number;
  name: string;
  unit: string;
}
/** Where a service is done (Release 4). */
export type ServicePlace = 'salon' | 'home' | 'both';
export type Service = Omit<Tables<'services'>, 'place'> & {
  place: ServicePlace;
  recipe: RecipeLine[];
  /** Pet services (Release 6): a size's own price and time, and what a coat adds. */
  size_prices: Pick<Tables<'service_size_prices'>, 'size' | 'price_minor' | 'duration_min' | 'home_price_minor' | 'home_duration_min'>[];
  coat_extras: Pick<Tables<'service_coat_extras'>, 'coat' | 'extra_minor' | 'extra_min'>[];
  /** Release 7: its add-ons on offer, and the people with a price or time of their own. */
  options: AddOnGroup[];
  staff_prices: StaffPrice[];
};

export interface Catalog {
  categories: Category[];
  services: Service[];
  items: InventoryItem[];
}

export function useCatalog(businessId: string) {
  return useQuery({
    queryKey: keys.catalog(businessId),
    queryFn: async (): Promise<Catalog> => {
      const [categories, services, items] = await Promise.all([
        supabase
          .from('service_categories')
          .select('*')
          .eq('business_id', businessId)
          .eq('archived', false)
          .order('sort'),
        supabase
          .from('services')
          .select('*, service_recipe_items(qty, item_id, inventory_items(name, unit)), size_prices:service_size_prices(size, price_minor, duration_min, home_price_minor, home_duration_min), coat_extras:service_coat_extras(coat, extra_minor, extra_min), option_groups:service_option_groups(id, name, pick, required, sort, items:service_options(id, name, price_minor, minutes, active, sort)), staff_prices:service_staff_prices(employee_id, price_minor, duration_min)')
          .eq('business_id', businessId)
          .order('name'),
        supabase
          .from('inventory_items')
          .select('id, name, unit, pack_size')
          .eq('business_id', businessId)
          .eq('active', true)
          .order('name'),
      ]);
      for (const r of [categories, services, items]) if (r.error) throw r.error;
      return {
        categories: categories.data ?? [],
        items: items.data ?? [],
        services: (services.data ?? []).map(({ service_recipe_items, option_groups, ...s }) => ({
          ...s,
          options: groupsOnOffer(option_groups ?? []),
          staff_prices: s.staff_prices ?? [],
          place: s.place as ServicePlace,
          recipe: (service_recipe_items ?? []).map((r) => ({
            item_id: r.item_id,
            qty: Number(r.qty),
            name: r.inventory_items?.name ?? '',
            unit: r.inventory_items?.unit ?? 'pcs',
          })),
        })),
      };
    },
  });
}

export interface ServiceInput {
  id?: string;
  category_id: string;
  name: string;
  price_minor: number;
  /** Minutes, or null when the service has no set time. */
  duration_min: number | null;
  buffer_min: number;
  requires_room: boolean;
  requires_patch_test: boolean;
  status?: 'active' | 'archived';
  /** Existing item by id, or a new item by name + unit (created on save); left out, the recipe stays as it is. */
  recipe?: { item_id?: string; item_name?: string; unit?: string; qty: number }[];
  /** "Earns Stamps" (Release 3.1 F): the Loyalty page's list of services; left out, it stays as it is. */
  earns_stamps?: boolean;
  /** Home Service (Release 4), sent together; left out, they stay as they are. Null: the usual price or time. */
  place?: ServicePlace;
  home_price_minor?: number | null;
  home_duration_min?: number | null;
  /** A pet service (Release 6); left out, it stays as it is. */
  for_pets?: boolean;
  /** Bather And Groomer (Release 6B): the bath's part of the time and price; both null: one person does it all. */
  bath_time_bps?: number | null;
  bath_price_bps?: number | null;
}

/** Saving or deleting a service also marks the services checked (migration 173) and may change the stamp list. */
function useServiceWrite<I, O = unknown>(businessId: string, write: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.catalog(businessId) }),
        client.invalidateQueries({ queryKey: keys.prepaid(businessId) }),
      ]),
  });
}

export function useSaveService(businessId: string) {
  return useServiceWrite(businessId, async (input: ServiceInput) => {
    const { data, error } = await supabase.rpc('save_service', {
      p: asJson({ ...input, business_id: businessId }),
    });
    if (error) throw error;
    return data;
  });
}

/** All of a pet service's size prices and coat extras, replaced together (Release 6). */
export function useSaveSizePrices(businessId: string) {
  return useServiceWrite(businessId, async (input: { service_id: string; sizes: object[]; coats: object[] }) => {
    const { error } = await supabase.rpc('save_size_prices', { p: asJson(input) });
    if (error) throw error;
  });
}

/** A group of add-ons as the service's form sends it; those left out are switched off or deleted by the database. */
export interface AddOnGroupInput {
  id?: string;
  name: string;
  pick: 'one' | 'any';
  required: boolean;
  items: { id?: string; name: string; price_minor: number; minutes: number }[];
}

/** All of a service's add-ons, replaced together (Release 7). */
export function useSaveAddOns(businessId: string) {
  return useServiceWrite(businessId, async (input: { service_id: string; groups: AddOnGroupInput[] }) => {
    const { error } = await supabase.rpc('save_service_options', { p_service: input.service_id, p_groups: asJson(input.groups) });
    if (error) throw error;
  });
}

/** Price By Person: everyone's own price and time for a service, replaced together (Release 7). */
export function useSaveStaffPrices(businessId: string) {
  return useServiceWrite(businessId, async (input: { service_id: string; rows: StaffPrice[] }) => {
    const { error } = await supabase.rpc('save_staff_prices', { p_service: input.service_id, p_rows: asJson(input.rows) });
    if (error) throw error;
  });
}

/** Free Time Inside A Service (Release 7): both numbers, or neither to take it away. */
export function useSaveFreeTime(businessId: string) {
  return useServiceWrite(businessId, async (input: { service_id: string } & FreeTimeDraft) => {
    const { error } = await supabase.rpc('save_free_time', { p_service: input.service_id, p_after: input.after, p_free: input.free, p_online: input.online });
    if (error) throw error;
  });
}

/** Deletes a service never sold, booked or used in a package, membership or recipe; otherwise `service_in_use`. */
export function useDeleteService(businessId: string) {
  return useServiceWrite(businessId, async (id: string) => {
    const { error } = await supabase.rpc('delete_service', { p_id: id });
    if (error) throw error;
  });
}

/** Got It on the starter-services note: "Check Your Services" is done. */
export function useMarkServicesChecked(businessId: string) {
  return useServiceWrite<void>(businessId, async () => {
    const { error } = await supabase.rpc('mark_services_checked', { p_business: businessId });
    if (error) throw error;
  });
}

/**
 * Whether the salon has looked at its services (businesses.services_checked_at, migration 173): a service changed,
 * added or deleted, or Got It on the starter note. Under the catalog's key, so every service write refreshes it.
 */
export function useServicesChecked(businessId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.catalog(businessId), 'checked'],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from('businesses')
        .select('services_checked_at')
        .eq('id', businessId)
        .single();
      if (error) throw error;
      return data.services_checked_at !== null;
    },
  });
}

/** Whether a service is on the Loyalty page's list (earns a stamp). */
export function useEarnsStamps(businessId: string, serviceId: string | undefined) {
  return useQuery({
    enabled: Boolean(serviceId),
    queryKey: [...keys.prepaid(businessId), 'earns-stamps', serviceId],
    queryFn: async (): Promise<boolean> => {
      const { count, error } = await supabase
        .from('loyalty_services')
        .select('service_id', { count: 'exact', head: true })
        .eq('service_id', serviceId!);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
}

export function useSaveCategory(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id?: string;
      name: string;
      icon: string;
      sort?: number;
      archived?: boolean;
    }) => {
      const { error } = input.id
        ? await supabase
            .from('service_categories')
            .update({
              name: input.name.trim(),
              icon: input.icon,
              archived: input.archived ?? false,
            })
            .eq('id', input.id)
        : await supabase.from('service_categories').insert({
            business_id: businessId,
            name: input.name.trim(),
            icon: input.icon,
            sort: input.sort ?? 99,
          });
      if (error) throw error.code === '23505' ? new Error('category_exists') : error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.catalog(businessId) }),
  });
}
