/**
 * Special Hours (22 Dec 2026): closed days, special opening hours, breaks, a branch's usual hours and when its day
 * ends. The database keeps the rules (booking times, attendance, closing); every change goes through one of its
 * functions. Days that are over never change.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BranchDays } from '@/lib/branchDay';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { MinuteRange } from './time';

export type BreakKey = 'friday_prayer' | 'lunch' | 'afternoon' | 'own';
export type HoursProblem = 'closed' | 'hours' | 'break' | 'staff';
export type HolidayNames = Partial<Record<'en' | 'ar' | 'hi' | 'ur' | 'es' | 'fr' | 'pt', string>>;

/** One entry of Special Hours as it runs now or next (a yearly one: this time's dates). */
export interface SpecialNotice {
  id: string;
  group_id: string;
  kind: 'closed' | 'open';
  /** The owner's own name for it. */
  name: string | null;
  holiday: string | null;
  names: HolidayNames | null;
  from: BusinessDate;
  to: BusinessDate;
  hours: MinuteRange[] | null;
  friday_hours: MinuteRange[] | null;
  day_end_min: number;
  estimated: boolean;
  repeats: boolean;
}

export interface SpecialHours extends SpecialNotice {
  staff: { employee_id: string; name: string; hours: MinuteRange[] | null }[];
  branches: string[];
}

export interface Break {
  id: string;
  /** Null: the whole branch. */
  employee_id: string | null;
  key: BreakKey;
  name: string | null;
  weekdays: number[];
  from_min: number;
  to_min: number;
}

export interface WeekHours {
  weekday: number;
  hours: MinuteRange[];
}

export interface BranchHours {
  today: BusinessDate;
  special: SpecialHours[];
  breaks: Break[];
  week: WeekHours[];
}

/** One business day of a branch: when it starts and ends (minutes after its first midnight), its hours and breaks. */
export interface HoursDay {
  date: BusinessDate;
  starts_at: string;
  start_min: number;
  end_min: number;
  special: Pick<SpecialNotice, 'id' | 'kind' | 'name' | 'holiday' | 'names' | 'estimated'> | null;
  /** Null: the branch has not said its hours for this day, so bookings follow the shifts. */
  open: MinuteRange[] | null;
  breaks: Pick<Break, 'employee_id' | 'key' | 'name' | 'from_min' | 'to_min'>[];
  /** Each person's times on a special day. */
  staff: Record<string, MinuteRange[]> | null;
}

export interface HoursBooking {
  id: string;
  scheduled_at: string;
  duration_min: number;
  customer_name: string | null;
  staff_name: string | null;
  has_phone: boolean;
  reason: HoursProblem;
  told_at: string | null;
}

export function useBranchHours(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.hours(branchId), 'list'],
    queryFn: async (): Promise<BranchHours> => {
      const { data, error } = await supabase.rpc('branch_hours_list', { p_branch: branchId });
      if (error) throw error;
      return data as unknown as BranchHours;
    },
  });
}

/** The days from one date to another, for the calendar and the queue. */
export function useHoursDays(branchId: string, from: BusinessDate, to: BusinessDate, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.hours(branchId), 'days', from, to],
    queryFn: async (): Promise<HoursDay[]> => {
      const { data, error } = await supabase.rpc('branch_hours', { p_branch: branchId, p_from: from, p_to: to });
      if (error) throw error;
      return data as unknown as HoursDay[];
    },
  });
}

/** Bookings still to come that no longer fit the hours. */
export function useHoursBookings(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.hours(branchId), 'bookings'],
    queryFn: () => fetchHoursBookings(branchId),
  });
}

export async function fetchHoursBookings(branchId: string): Promise<HoursBooking[]> {
  const { data, error } = await supabase.rpc('hours_bookings', { p_branch: branchId });
  if (error) throw error;
  return (data ?? []) as HoursBooking[];
}

export async function fetchBranchDays(branchId: string): Promise<BranchDays> {
  const { data, error } = await supabase.rpc('branch_days', { p_branch: branchId });
  if (error) throw error;
  return data as unknown as BranchDays;
}

/** After any change: the hours, and all that follows them (calendar, booking times, attendance, Home, closing, leave). */
function useInvalidateHours(businessId: string, branchId: string) {
  const client = useQueryClient();
  return () => {
    for (const queryKey of [keys.hours(branchId), keys.appointments(branchId), ['slots', branchId], keys.attendance(branchId), keys.dashboard(branchId), keys.closing(branchId), keys.leave(businessId)]) {
      void client.invalidateQueries({ queryKey });
    }
  };
}

export interface SpecialInput {
  group_id?: string;
  branch_ids: string[];
  kind: 'closed' | 'open';
  name: string | null;
  holiday: string | null;
  names: HolidayNames | null;
  from: BusinessDate;
  to: BusinessDate;
  hours: MinuteRange[] | null;
  friday_hours: MinuteRange[] | null;
  day_end_min: number;
  estimated: boolean;
  repeats: boolean;
  staff: { employee_id: string; hours: MinuteRange[] | null }[];
}

export function useSaveSpecialHours(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (input: SpecialInput) => {
      const { error } = await supabase.rpc('save_special_hours', { p: asJson(input) });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export function useRemoveSpecialHours(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (input: { group_id: string; branch_ids: string[] }) => {
      const { error } = await supabase.rpc('remove_special_hours', { p_group: input.group_id, p_branches: input.branch_ids });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export interface BreakInput {
  id?: string;
  branch_ids: string[];
  employee_id: string | null;
  key: BreakKey;
  name: string | null;
  weekdays: number[];
  from_min: number;
  to_min: number;
}

export function useSaveBreak(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (input: BreakInput) => {
      const { error } = await supabase.rpc('save_break', { p: asJson(input) });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export function useRemoveBreak(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('remove_break', { p_id: id });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

/** The branch's usual hours; a weekday left out has none (owner). */
export function useSetWeekHours(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (days: WeekHours[]) => {
      const { error } = await supabase.rpc('set_week_hours', { p_branch: branchId, p_days: asJson(days) });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

/** When the branch's day ends, and its time zone (null: the salon's). Answers the first day it counts from (owner). */
export function useSetBranchDay(businessId: string, branchId: string) {
  const done = useInvalidateHours(businessId, branchId);
  return useMutation({
    mutationFn: async (input: { day_end_min: number; timezone: string | null }) => {
      const { data, error } = await supabase.rpc('set_branch_day', {
        p_branch: branchId,
        p_day_end_min: input.day_end_min,
        // Null: the salon's own time zone; the generated types do not allow null here.
        p_timezone: input.timezone as string,
      });
      if (error) throw error;
      return data as unknown as { from: BusinessDate };
    },
    onSuccess: done,
  });
}
