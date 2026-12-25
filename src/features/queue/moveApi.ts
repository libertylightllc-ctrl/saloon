/**
 * Moving a booking (Release 1): the free times to move it to (the same rules as a new booking, the booking itself not
 * counting) and the move itself. The database checks everything again: who may move it, a free time, a free room.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { BusinessDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

import type { Appointment } from './api';
import { invalidateBookingLists, messageKey } from './messageApi';

/** `batherId`: another bather for a pet that has one (Release 6B); left out, the same one. */
export function useMoveSlots(id: string | null, date: BusinessDate, employeeId: string | null, enabled: boolean, batherId: string | null = null) {
  return useQuery({
    enabled: enabled && Boolean(id),
    queryKey: ['move-slots', id, date, employeeId, batherId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('move_slots', {
        p_id: id!,
        p_date: date,
        ...(employeeId ? { p_employee: employeeId } : {}),
        ...(batherId ? { p_bather: batherId } : {}),
      });
      if (error) throw error;
      return data;
    },
  });
}

export interface MoveTarget {
  /** The new start, an exact instant (ISO). */
  at: string;
  employeeId: string | null;
  roomId: string | null;
  /** Another bather (Release 6B). */
  batherId?: string | null;
}

export function useMoveAppointment(branchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, target }: { id: string; target: MoveTarget }) => {
      const { error } = await supabase.rpc('move_appointment', {
        p_id: id,
        p_at: target.at,
        ...(target.employeeId ? { p_employee: target.employeeId } : {}),
        ...(target.roomId ? { p_room: target.roomId } : {}),
        ...(target.batherId ? { p_bather: target.batherId } : {}),
      });
      if (error) throw error;
    },
    // Moved, or refused because the time was just taken: either way the lists and free times are out of date.
    onSettled: (_d, _e, { id }) => {
      invalidateBookingLists(qc, branchId);
      void qc.invalidateQueries({ queryKey: messageKey(id) });
      void qc.invalidateQueries({ queryKey: ['move-slots', id] });
    },
  });
}

/**
 * Whether a login may move this booking: the queue's people any booking, a stylist their own (to another time). One that
 * a bather and a groomer share is moved by the front desk; several pets at home are moved together ("Move All Pets").
 */
export function mayMove(
  item: Pick<Appointment, 'employee_id' | 'bath_min' | 'group_id' | 'home_visits'> & { status: string },
  who: { canBook: boolean; staff: boolean; myEmployeeId: string | null },
): boolean {
  if (item.status !== 'booked' || !who.canBook || (item.home_visits && item.group_id)) return false;
  if (who.staff && item.bath_min !== null) return false;
  return !who.staff || (who.myEmployeeId !== null && item.employee_id === who.myEmployeeId);
}
