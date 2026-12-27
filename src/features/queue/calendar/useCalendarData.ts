/**
 * What the calendar shows for one day (Release 1): the visits this login may see (a stylist: their own and those with
 * nobody yet; everyone else's only as busy times, without client names), the people and their weekly shifts, and the
 * rooms. Bookings and walk-ins that are booked, waiting, under way or done; not missed or cancelled ones.
 */
import { useQuery } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { useLeaveDay } from '@/features/leave/api';
import { keys } from '@/features/live/useLiveSync';
import { modeConfig } from '@/features/mode/modeConfig';
import type { BusinessDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import { APPOINTMENT_SELECT, useBusyTimes, useEmployees, useRooms, type Appointment } from '../api';
import { visitServices } from '../visitServices';
import { freeBlocks, pairBlocks, type CalItem, type Shift } from './layout';

const SHOWN = ['booked', 'waiting', 'in_progress', 'completed'];

export function useDayAppointments(branchId: string, date: BusinessDate) {
  return useQuery({
    queryKey: [...keys.appointments(branchId), date, date],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('branch_id', branchId)
        .eq('business_date', date)
        .order('scheduled_at');
      if (error) throw error;
      return data as unknown as Appointment[];
    },
  });
}

export function useShifts(businessId: string) {
  return useQuery({
    queryKey: [...keys.team(businessId), 'shifts'],
    queryFn: async (): Promise<Shift[]> => {
      const { data, error } = await supabase
        .from('rosters')
        .select('employee_id, weekday, start_time, end_time')
        .eq('business_id', businessId);
      if (error) throw error;
      return data;
    },
  });
}

export const toCalItem = (a: Appointment): CalItem => ({
  id: a.id,
  status: a.status as CalItem['status'],
  source: a.source,
  scheduled_at: a.scheduled_at,
  duration_min: a.duration_min,
  employee_id: a.employee_id,
  room_id: a.room_id,
  customer_name: a.pets ? [a.pets.name, a.customer_name].filter(Boolean).join(' · ') : a.customer_name,
  customer_id: a.customer_id,
  services: visitServices(a),
  home: a.home_visits !== null,
  travel_before_min: a.home_visits?.travel_before_min,
  travel_after_min: a.home_visits?.travel_after_min,
});

export function useCalendarData(date: BusinessDate, own: boolean) {
  const { business, branch } = useWorkspace();
  const visits = useDayAppointments(branch.id, date);
  const busy = useBusyTimes(branch.id, date, own);
  const people = useEmployees(branch.id);
  const shifts = useShifts(business.id);
  const rooms = useRooms(branch.id, modeConfig[branch.mode].usesRooms);
  // Who is on leave that day: their column says so and offers no times (Release 2).
  const leaves = useLeaveDay(business.id, branch.id, date);

  const mine = (visits.data ?? []).filter((a) => SHOWN.includes(a.status));
  const seen = new Set(mine.map((a) => a.id));
  const others: CalItem[] = own
    ? (busy.data ?? [])
        .filter((b) => !seen.has(b.appointment_id) && SHOWN.includes(b.status))
        .flatMap((b) =>
          freeBlocks({
          id: b.appointment_id,
          status: b.status as CalItem['status'],
          source: 'staff',
          scheduled_at: b.scheduled_at,
          duration_min: b.duration_min,
          employee_id: b.employee_id,
          room_id: null,
          customer_name: null,
          services: [],
          busy: true,
          travel_before_min: b.travel_before_min,
          travel_after_min: b.travel_after_min,
        }, b),
        )
    : [];

  return {
    visits,
    appointments: mine,
    /** For the people's columns, a visit two people share is two blocks, and one with free time inside too; a room holds it once. */
    items: [...mine.flatMap((a) => (a.free_min ? freeBlocks(toCalItem(a), a) : pairBlocks(toCalItem(a), a))), ...others],
    roomItems: mine.map(toCalItem),
    people: people.data ?? [],
    shifts: shifts.data ?? [],
    rooms: rooms.data ?? [],
    leaves: leaves.data,
    loading: visits.isPending || people.isPending || shifts.isPending,
  };
}

export type QueueView = 'list' | 'calendar';

/**
 * List or Calendar, remembered per login on this device (decision 4, 15 Dec 2026). Until chosen: Calendar where the
 * salon type works by appointment (Women's Beauty Parlour, Beauty & Wellness Studio), List where it is walk-ins first.
 */
export function useQueueView(): [QueueView, (view: QueueView) => void] {
  const { member, branch } = useWorkspace();
  const key = `queue-view:${member.id}`;
  const fallback: QueueView =
    modeConfig[branch.mode].queueFirst === 'appointment' ? 'calendar' : 'list';
  const [view, setView] = useState<QueueView | null>(null);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((v) => live && setView(v === 'list' || v === 'calendar' ? v : null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return [
    view ?? fallback,
    (next) => {
      setView(next);
      void AsyncStorage.setItem(key, next).catch(() => {});
    },
  ];
}
