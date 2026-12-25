/**
 * Home Service (Release 4): the branch's settings and service areas, customers' addresses, the day's home visits with
 * On My Way, Arrived and Done, and the cash stylists hold until it is handed in. Every change goes through a database
 * function; the reads follow the same rules (a stylist sees only their own visits).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession, useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { useLocked } from '@/features/plan/locks';
import type { Tables } from '@/lib/database.types';
import type { BusinessDate } from '@/lib/dates';
import type { Minor } from '@/lib/money';
import { asJson, supabase } from '@/lib/supabase';

import type { Address } from './address';
import type { AreaRule, FeeKind, Pin } from './geo';

export type TravelTax = 'as_services' | 'standard' | 'none';

export interface HomeSettings {
  on: boolean;
  pin: Pin | null;
  travelMin: number;
  travelTax: TravelTax;
  travelCommission: boolean;
  staffHomePay: boolean;
}

/** A branch's Home Service settings, with what the database uses when one was never set. */
export function homeSettings(
  branch: Pick<Tables<'branches'>, 'settings' | 'lat' | 'lng'>,
): HomeSettings {
  const s = (branch.settings ?? {}) as Record<string, unknown>;
  const lat = branch.lat ?? null;
  const lng = branch.lng ?? null;
  return {
    on: s.home_service === true,
    pin: lat === null || lng === null ? null : { lat: Number(lat), lng: Number(lng) },
    travelMin: typeof s.travel_min === 'number' ? s.travel_min : 30,
    travelTax:
      s.travel_tax === 'standard' || s.travel_tax === 'none' ? s.travel_tax : 'as_services',
    travelCommission: s.travel_commission === true,
    staffHomePay: s.staff_home_pay === true,
  };
}

/** This branch's settings; `ready`: new home visits can be booked (turned on, and in the salon's plan). */
export function useHomeSettings(): HomeSettings & { ready: boolean } {
  const { branch } = useWorkspace();
  const locked = useLocked()('home_service');
  const settings = homeSettings(branch);
  return { ...settings, ready: settings.on && !locked };
}

export interface HomeSettingsInput {
  home_service?: boolean;
  lat?: number;
  lng?: number;
  travel_min?: number;
  travel_tax?: TravelTax;
  travel_commission?: boolean;
  staff_home_pay?: boolean;
}

export function useSaveHomeSettings(branchId: string) {
  const { reload } = useSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: HomeSettingsInput) => {
      const { error } = await supabase.rpc('save_home_service', {
        p_branch: branchId,
        p: asJson(input),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      void client.invalidateQueries({ queryKey: keys.homeVisits(branchId) });
      await reload();
    },
  });
}

// ── Service areas ────────────────────────────────────────────────────────────────────────────────────────────────

export interface Area extends AreaRule {
  id: string;
  shape: 'radius' | 'drawn';
  fee_kind: FeeKind;
  active: boolean;
}

export type AreaInput = Omit<Area, 'id'> & { id?: string };

/** The branch's areas in the order they were made (the one first made wins between two equal fees). */
export function useAreas(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.homeVisits(branchId), 'areas'],
    queryFn: async (): Promise<Area[]> => {
      const { data, error } = await supabase
        .from('service_areas')
        .select('id, name, shape, radius_m, points, fee_kind, fee_minor, min_order_minor, active')
        .eq('branch_id', branchId)
        .order('created_at')
        .order('id');
      if (error) throw error;
      return data as unknown as Area[];
    },
  });
}

function useInvalidateHome(branchId: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: keys.homeVisits(branchId) });
    void client.invalidateQueries({ queryKey: keys.appointments(branchId) });
    void client.invalidateQueries({ queryKey: keys.dashboard(branchId) });
  };
}

export function useSaveArea(branchId: string) {
  const invalidate = useInvalidateHome(branchId);
  return useMutation({
    mutationFn: async (input: AreaInput) => {
      const { data, error } = await supabase.rpc('save_area', {
        p: asJson({ ...input, branch_id: branchId }),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteArea(branchId: string) {
  const invalidate = useInvalidateHome(branchId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('delete_area', { p_id: id });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

// ── A customer's addresses ───────────────────────────────────────────────────────────────────────────────────────

export interface SavedAddress extends Address {
  id: string;
  customer_id: string;
  label: string;
  note: string | null;
  lat: number | null;
  lng: number | null;
}

export function useAddresses(businessId: string, customerId: string | null, enabled = true) {
  return useQuery({
    enabled: enabled && Boolean(customerId),
    queryKey: [...keys.customers(businessId), 'addresses', customerId],
    queryFn: async (): Promise<SavedAddress[]> => {
      const { data, error } = await supabase
        .from('customer_addresses')
        .select('id, customer_id, label, country_code, lines, note, lat, lng')
        .eq('customer_id', customerId!)
        .is('removed_at', null)
        .order('created_at');
      if (error) throw error;
      return data as unknown as SavedAddress[];
    },
  });
}

/** An address as the forms hold it; `save`: keep it for the customer's next visit. */
export interface AddressInput extends Address {
  lat?: number | null;
  lng?: number | null;
  save?: boolean;
}

export function useSaveAddress(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: AddressInput & { id?: string; customer_id: string }) => {
      const { data, error } = await supabase.rpc('save_address', {
        p: asJson({ ...input, branch_id: branchId }),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}

export function useRemoveAddress(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('remove_address', { p_branch: branchId, p_id: id });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}

// ── Booking at home, and the visit's day ─────────────────────────────────────────────────────────────────────────

/** What create_appointment and set_visit_address take for a visit at home. */
export interface HomeBookingInput {
  address_id?: string;
  address?: AddressInput;
  /** Typed by the front desk; left out, it is worked out from the pin. */
  fee_minor?: Minor;
  travel_min?: number;
}

export function useChangeVisitAddress(branchId: string) {
  const invalidate = useInvalidateHome(branchId);
  return useMutation({
    mutationFn: async (input: { id: string; home: HomeBookingInput }) => {
      const { error } = await supabase.rpc('set_visit_address', {
        p_id: input.id,
        p_home: asJson(input.home),
      });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export type VisitStep = 'on_my_way' | 'arrived' | 'done';

export interface VisitStepResult {
  status: string;
  on_my_way_at: string | null;
  arrived_at: string | null;
  done_at: string | null;
  customer_name: string | null;
  language: string | null;
  phone: string | null;
  phone_hidden: boolean;
}

export function useVisitStep(branchId: string) {
  const invalidate = useInvalidateHome(branchId);
  return useMutation({
    mutationFn: async (input: { id: string; step: VisitStep; also?: string[] }): Promise<VisitStepResult> => {
      // Done is each pet's own step; On My Way and Arrived count for all of them.
      for (const id of input.also ?? []) {
        const { error } = await supabase.rpc('visit_step', { p_id: id, p_step: input.step });
        if (error) throw error;
      }
      const { data, error } = await supabase.rpc('visit_step', {
        p_id: input.id,
        p_step: input.step,
      });
      if (error) throw error;
      return data as unknown as VisitStepResult;
    },
    onSettled: invalidate,
  });
}

export interface HomeVisit {
  id: string;
  /** Several pets in one visit (Release 6B). */
  group_id: string | null;
  pet: { id: string; name: string; kind: string } | null;
  status: Tables<'appointments'>['status'];
  scheduled_at: string;
  duration_min: number;
  employee_id: string | null;
  staff_name: string | null;
  customer_name: string | null;
  phone: string | null;
  notes: string | null;
  address: Address;
  lat: number | null;
  lng: number | null;
  distance_m: number | null;
  fee_minor: Minor;
  travel_min: number;
  on_my_way_at: string | null;
  arrived_at: string | null;
  done_at: string | null;
  sale_id: string | null;
  services: { name: string; price_minor: Minor }[];
  can_take_payment: boolean;
}

/** A day's home visits in order: a stylist their own, the front desk everyone's. */
export function useHomeVisits(branchId: string, date: BusinessDate, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.homeVisits(branchId), 'day', date],
    // What another phone does (On My Way, Arrived) also shows without the live connection.
    refetchInterval: 60_000,
    queryFn: async (): Promise<HomeVisit[]> => {
      const { data, error } = await supabase.rpc('home_visits_on', {
        p_branch: branchId,
        p_date: date,
      });
      if (error) throw error;
      return data as unknown as HomeVisit[];
    },
  });
}

// ── Cash with stylists ───────────────────────────────────────────────────────────────────────────────────────────

/** The cash the signed-in stylist holds from home visits: not handed in yet. */
export function useMyHomeCash(branchId: string, employeeId: string | null) {
  return useQuery({
    enabled: Boolean(employeeId),
    queryKey: [...keys.homeVisits(branchId), 'cash', employeeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('stylist_cash')
        .select('id, amount_minor, business_date')
        .eq('branch_id', branchId)
        .eq('employee_id', employeeId!)
        .is('handed_in_on', null)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

export function useHandInCash(branchId: string, businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { data, error } = await supabase.rpc('hand_in_cash', {
        p_branch: branchId,
        p_ids: ids,
      });
      if (error) throw error;
      return data as unknown as { amount_minor: Minor; visits: number };
    },
    onSettled: () => {
      for (const queryKey of [
        keys.closing(branchId),
        keys.homeVisits(branchId),
        keys.dashboard(branchId),
        ['accounts', businessId],
        ['reports', branchId],
      ])
        void client.invalidateQueries({ queryKey });
    },
  });
}
