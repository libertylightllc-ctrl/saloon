import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Address } from '@/features/home/address';
import type { FreeTime } from '@/features/catalog/freeTime';
import type { HomeBookingInput } from '@/features/home/api';
import { keys } from '@/features/live/useLiveSync';
import type { Coat, Kind, Size, Vaccination } from '@/features/pets/petRules';
import { branchToday } from '@/lib/branchDay';
import type { Tables } from '@/lib/database.types';
import { shiftBusinessDate, type BusinessDate } from '@/lib/dates';
import { cancelError } from '@/lib/errors';
import { asJson, supabase } from '@/lib/supabase';

import { STOPPED, useShowAtOnce, useShowStopped } from './shownAtOnce';
import type { CancelledBy } from './WhoCancels';

export type Appointment = Omit<Tables<'appointments'>, 'pet_size' | 'pet_coat'> & {
  appointment_services: Pick<Tables<'appointment_services'>, 'id' | 'service_id' | 'name_snapshot' | 'price_minor' | 'duration_min'>[];
  /** Release 7: the add-ons booked with its services. */
  appointment_options: Pick<Tables<'appointment_options'>, 'id' | 'service_id' | 'option_id' | 'name_snapshot' | 'price_minor' | 'minutes'>[];
  employees: Pick<Tables<'employees'>, 'full_name' | 'colour'> | null;
  rooms: Pick<Tables<'rooms'>, 'name'> | null;
  /** Release 4: a visit at the customer's home (a stylist reads only their own); null at the salon. */
  home_visits: HomeOfVisit | null;
  /** Release 6: the pet it is for (a groomer reads only their own bookings' pets); null everywhere else. */
  pets: PetOfVisit | null;
  /** Release 7 C-1: the cancellation policy that counts for it; none while the salon has none. */
  booking_policies: Pick<Tables<'booking_policies'>, 'language' | 'words'> | null;
  pet_size: Size | null;
  pet_coat: Coat | null;
};
export type PetOfVisit = Pick<Tables<'pets'>, 'name' | 'breed' | 'allergies' | 'warnings' | 'notes'> & {
  kind: Kind;
  vaccinations: Vaccination[];
};
export type HomeOfVisit = Omit<Tables<'home_visits'>, 'address' | 'business_id' | 'branch_id' | 'created_at'> & { address: Address };

/** What the queue and the calendar read for each visit. */
export const APPOINTMENT_SELECT =
  '*, appointment_services(id, service_id, name_snapshot, price_minor, duration_min), appointment_options(id, service_id, option_id, name_snapshot, price_minor, minutes), employees(full_name, colour), rooms(name), home_visits(appointment_id, address_id, address, lat, lng, area_id, distance_m, fee_minor, fee_by_hand, travel_before_min, travel_after_min, on_my_way_at, arrived_at, done_at), pets(name, kind, breed, allergies, warnings, notes, vaccinations:pet_vaccinations(id, name, given_on, expires_on, removed_at)), booking_policies(language, words)';
export type Employee = Pick<
  Tables<'employees'>,
  'id' | 'business_id' | 'branch_id' | 'member_id' | 'full_name' | 'role_title' | 'commission_bps' | 'colour' | 'active' | 'created_at'
>;
export type Room = Tables<'rooms'>;
export type QueueDay = 'today' | 'tomorrow' | 'week';

export function dayRange(day: QueueDay, timeZone: string): [BusinessDate, BusinessDate] {
  const today = branchToday(timeZone);
  if (day === 'today') return [today, today];
  if (day === 'tomorrow') return [shiftBusinessDate(today, 1), shiftBusinessDate(today, 1)];
  return [today, shiftBusinessDate(today, 6)];
}

export function useAppointments(branchId: string, timeZone: string, day: QueueDay) {
  const [from, to] = dayRange(day, timeZone);
  return useQuery({
    queryKey: [...keys.appointments(branchId), from, to],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('branch_id', branchId)
        .gte('business_date', from)
        .lte('business_date', to)
        .order('scheduled_at');
      if (error) throw error;
      return data as unknown as Appointment[];
    },
  });
}

/** Every online booking still waiting for the salon's yes (Release 7), whatever its day, the first visit first. */
export function useBookingRequests(branchId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: [...keys.appointments(branchId), 'requests'],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('branch_id', branchId)
        .eq('status', 'booked')
        .eq('approval', 'waiting')
        .order('scheduled_at');
      if (error) throw error;
      return data as unknown as Appointment[];
    },
  });
}

/** Everyone's booked times on one day, with no client names (busy_times): a stylist's "The rest of the team". */
export function useBusyTimes(branchId: string, date: BusinessDate, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: [...keys.appointments(branchId), 'busy', date],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('busy_times', { p_branch: branchId, p_date: date });
      if (error) throw error;
      return data;
    },
  });
}

export function useAppointment(branchId: string, id: string | undefined) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: [...keys.appointments(branchId), 'one', id],
    queryFn: async (): Promise<Appointment> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('id', id!)
        .single();
      if (error) throw error;
      return data as unknown as Appointment;
    },
  });
}

export function useEmployees(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['employees', branchId],
    queryFn: async (): Promise<Employee[]> => {
      const { data, error } = await supabase
        .from('employees')
        .select('id, business_id, branch_id, member_id, full_name, role_title, commission_bps, colour, active, created_at')
        .eq('branch_id', branchId)
        .eq('active', true)
        .neq('role_title', 'cashier')
        .order('full_name');
      if (error) throw error;
      return data;
    },
  });
}

export function useRooms(branchId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: keys.rooms(branchId),
    queryFn: async (): Promise<Room[]> => {
      const { data, error } = await supabase.from('rooms').select('*').eq('branch_id', branchId).eq('active', true).order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useAvailableSlots(
  branchId: string,
  date: BusinessDate,
  duration: number,
  employeeId: string | null,
  enabled = true,
  /** The person's Day Off, booked anyway after the warning (Release 2); leave is never bookable. */
  dayOff = false,
  /** A home visit's minutes of travel each way (Release 4). */
  travel = 0,
  /** The free time inside the visit (Release 7): other bookings may be in it. */
  gap: FreeTime | null = null,
) {
  return useQuery({
    enabled,
    queryKey: ['slots', branchId, date, duration, employeeId, dayOff, travel, gap?.after, gap?.free],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('available_slots', {
        p_branch: branchId,
        p_date: date,
        p_duration: duration,
        p_employee: employeeId ?? undefined,
        p_day_off: dayOff || undefined,
        p_travel: travel || undefined,
        p_free_from: gap?.after,
        p_free_min: gap?.free,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface NewAppointment {
  kind: 'walk_in' | 'booking';
  customer_id?: string | null;
  guest_name?: string | null;
  service_ids: string[];
  /** Release 7: the add-ons chosen for those services. */
  option_ids?: string[];
  employee_id?: string | null;
  room_id?: string | null;
  scheduled_at?: string | null;
  notes?: string | null;
  deposit_minor?: number;
  deposit_method?: 'cash' | 'card' | 'wallet' | null;
  /** At the customer's home (Release 4). */
  home?: HomeBookingInput;
  /** A pet nobody saved yet, priced by its size (Release 6). */
  pet_size?: string | null;
  /** Who baths it, chosen on purpose (Release 6B). */
  bather_id?: string | null;
}

function useInvalidateQueue(branchId: string) {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: keys.appointments(branchId) });
    void client.invalidateQueries({ queryKey: keys.dashboard(branchId) });
  };
}

export function useCreateAppointment(branchId: string) {
  const invalidate = useInvalidateQueue(branchId);
  return useMutation({
    mutationFn: async (input: NewAppointment) => {
      const { data, error } = await supabase.rpc('create_appointment', { p: asJson({ ...input, branch_id: branchId }) });
      if (error) throw error;
      return data;
    },
    onSuccess: invalidate,
  });
}

/** Confirm or Decline a booking the salon approves first (Release 7). */
export function useAnswerBooking(branchId: string) {
  const invalidate = useInvalidateQueue(branchId);
  return useMutation({
    mutationFn: async ({ id, yes, reason }: { id: string; yes: boolean; reason?: string }) => {
      const { error } = await supabase.rpc('answer_booking', { p_id: id, p_yes: yes, p_reason: reason });
      if (error) throw error;
    },
    // Also after a refusal: someone else has answered it, or its time is over.
    onSettled: invalidate,
  });
}

/** putBack and cancelStarted: a visit started by mistake (the owner and managers). */
export type QueueAction = 'checkIn' | 'start' | 'noShow' | 'undoNoShow' | 'cancel' | 'putBack' | 'cancelStarted' | 'noBill';

/** Check In and Start show at once and are put back when saving fails; the others show when they are saved. */
/** by: who cancels. When it is the salon, the advance payment always goes back in full. */
export type QueueInput = { action: QueueAction; id: string; reason?: string; group?: string; by?: CancelledBy };

export function useQueueAction(branchId: string) {
  const invalidate = useInvalidateQueue(branchId);
  const show = useShowAtOnce(branchId);
  const stopped = useShowStopped(branchId);
  return useMutation({
    onMutate: ({ action, id }: QueueInput) =>
      action === 'checkIn' || action === 'start' ? show(id, action) : undefined,
    mutationFn: async ({ action, id, reason, group, by }: QueueInput) => {
      const result =
        group && action === 'noShow'
          ? await supabase.rpc('group_no_show', { p_group: group })
          : group && action === 'cancel'
            ? await supabase.rpc('cancel_group', { p_group: group, p_reason: reason ?? '', p_by: by })
            : action === 'checkIn'
          ? await supabase.rpc('check_in', { p_id: id })
          : action === 'start'
            ? await supabase.rpc('start_service', { p_id: id })
            : action === 'noShow'
              ? await supabase.rpc('mark_no_show', { p_id: id })
              : action === 'undoNoShow'
                ? await supabase.rpc('undo_no_show', { p_id: id, p_reason: reason })
                : action === 'putBack'
                  ? await supabase.rpc('put_back_visit', { p_id: id })
                  : action === 'cancelStarted'
                    ? await supabase.rpc('cancel_started_visit', { p_id: id, p_reason: reason ?? '' })
                    : action === 'noBill'
                      ? await supabase.rpc('complete_without_bill', { p_id: id, p_reason: reason ?? '' })
                : await supabase.rpc('cancel_appointment', { p_id: id, p_reason: reason ?? '', p_by: by });
      if (result.error) throw action === 'cancel' ? cancelError(result.error) : result.error;
      return result.data;
    },
    onSuccess: (result, { action, id, group }) => {
      if (action in STOPPED) stopped({ id, group }, STOPPED[action as keyof typeof STOPPED], result);
    },
    onError: (_error, _input, putBack) => putBack?.(),
    onSettled: invalidate,
  });
}
