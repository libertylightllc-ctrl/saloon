/**
 * Staff leave (Release 2, Part A): the salon's leave types, requests and leave, days used and left, who is away on a
 * day, and the leave report. Every change goes through one database function; leave is never deleted (declined or
 * cancelled instead). Managers decide for their branch, never their own; the owner sets types and days per year.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate, MonthKey } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

export type LeavePay = 'full' | 'half' | 'none';
export type LeaveCounts = 'every_day' | 'working_days';
export type LeaveHalf = 'morning' | 'afternoon';
export type LeaveStatus = 'requested' | 'approved' | 'declined' | 'cancelled';
export type StarterKey = 'annual' | 'sick' | 'unpaid' | 'other';
/** What leave covers on one day: all of it, or one half. */
export type LeaveOn = 'day' | LeaveHalf;

export const LEAVE_PAYS: LeavePay[] = ['full', 'half', 'none'];
export const LEAVE_COUNTS: LeaveCounts[] = ['every_day', 'working_days'];

export interface LeaveType {
  id: string;
  key: StarterKey | null;
  /** Null: a starter, named in the reader's language. */
  name: string | null;
  pay: LeavePay;
  counts: LeaveCounts;
  active: boolean;
  sort: number;
}

export interface Leave {
  id: string;
  employee_id: string;
  branch_id: string;
  leave_type_id: string;
  start_date: BusinessDate;
  end_date: BusinessDate;
  half: LeaveHalf | null;
  pay: LeavePay;
  status: LeaveStatus;
  note: string | null;
  decision_note: string | null;
  /** Who asked or added it: the person themselves, or the owner or a manager adding it. */
  requested_by: string | null;
  created_at: string;
  decided_at: string | null;
  employees: { full_name: string; member_id: string | null } | null;
  leave_types: { key: StarterKey | null; name: string | null } | null;
}

export interface LeaveBalance {
  leave_type_id: string;
  key: StarterKey | null;
  name: string | null;
  pay: LeavePay;
  counts: LeaveCounts;
  active: boolean;
  /** Days per year; null: nothing is counted for this person. */
  allowance: number | null;
  /** This leave year's change by hand (+ or −). */
  adjust: number;
  used: number;
  /** Asked for, not decided yet. */
  requested: number;
  remaining: number | null;
  year_from: BusinessDate;
  year_to: BusinessDate;
}

/** A booking or waiting visit on a leave's days, to move. */
export interface LeaveBooking {
  appointment_id: string;
  scheduled_at: string;
  duration_min: number;
  customer_name: string | null;
  status: string;
}

export interface LeaveReportRow {
  employee_id: string;
  full_name: string;
  leave_type_id: string;
  key: StarterKey | null;
  name: string | null;
  month_days: number;
  year_days: number;
  allowance: number | null;
  remaining: number | null;
  /** Days of pay lost this month (a half-paid day counts half). */
  unpaid_days: number;
}

const leaveKey = keys.leave;
const num = (v: unknown) => Number(v ?? 0);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

const LEAVE_COLUMNS =
  'id, employee_id, branch_id, leave_type_id, start_date, end_date, half, pay, status, note, decision_note, requested_by, created_at, decided_at, employees(full_name, member_id), leave_types(key, name)';

export function useLeaveTypes(businessId: string) {
  return useQuery({
    queryKey: [...leaveKey(businessId), 'types'],
    queryFn: async (): Promise<LeaveType[]> => {
      const { data, error } = await supabase
        .from('leave_types')
        .select('id, key, name, pay, counts, active, sort')
        .eq('business_id', businessId)
        .order('sort')
        .order('created_at');
      if (error) throw error;
      return data as LeaveType[];
    },
  });
}

/**
 * Leave as this login may see it: one person's (theirs, or someone's page), or a branch's (owner and managers), newest
 * first, or soonest first with `soonest` (requests waiting, leave coming up). `statuses` narrows it.
 */
export function useLeaves(
  businessId: string,
  filter: { employeeId?: string; branchId?: string; statuses?: LeaveStatus[]; endsFrom?: BusinessDate; soonest?: boolean },
  enabled = true,
) {
  return useQuery({
    enabled: enabled && Boolean(filter.employeeId || filter.branchId),
    queryKey: [...leaveKey(businessId), 'list', filter],
    queryFn: async (): Promise<Leave[]> => {
      let q = supabase.from('leaves').select(LEAVE_COLUMNS).eq('business_id', businessId);
      if (filter.employeeId) q = q.eq('employee_id', filter.employeeId);
      if (filter.branchId) q = q.eq('branch_id', filter.branchId);
      if (filter.statuses) q = q.in('status', filter.statuses);
      if (filter.endsFrom) q = q.gte('end_date', filter.endsFrom);
      const { data, error } = await q.order('start_date', { ascending: Boolean(filter.soonest) }).limit(200);
      if (error) throw error;
      return data as unknown as Leave[];
    },
  });
}

/** Everyone working at a branch (the front desk too: anyone can take leave), for Add Leave. */
export function useBranchPeople(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['employees', branchId, 'everyone'],
    queryFn: async (): Promise<{ id: string; full_name: string; member_id: string | null }[]> => {
      const { data, error } = await supabase
        .from('employees')
        .select('id, full_name, member_id')
        .eq('branch_id', branchId)
        .eq('active', true)
        .order('full_name');
      if (error) throw error;
      return data;
    },
  });
}

/** Days used and left per type, in the leave year of a day (today by default). */
export function useLeaveBalances(businessId: string, employeeId: string | null | undefined, on?: BusinessDate) {
  return useQuery({
    enabled: Boolean(employeeId),
    queryKey: [...leaveKey(businessId), 'balances', employeeId, on ?? 'today'],
    queryFn: async (): Promise<LeaveBalance[]> => {
      const { data, error } = await supabase.rpc('leave_balances', { p_employee: employeeId!, p_on: on });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        key: r.key as StarterKey | null,
        pay: r.pay as LeavePay,
        counts: r.counts as LeaveCounts,
        allowance: numOrNull(r.allowance),
        adjust: num(r.adjust),
        used: num(r.used),
        requested: num(r.requested),
        remaining: numOrNull(r.remaining),
      }));
    },
  });
}

/** Who is away in a branch on a day, and where their half day splits (minutes from midnight). No types or notes. */
export function useLeaveDay(businessId: string, branchId: string, date: BusinessDate, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...leaveKey(businessId), 'day', branchId, date],
    queryFn: async (): Promise<Map<string, { leave: LeaveOn; split: number }>> => {
      const { data, error } = await supabase.rpc('leave_day', { p_branch: branchId, p_date: date });
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.employee_id, { leave: r.leave as LeaveOn, split: Number(r.split_min) }]));
    },
  });
}

export function useLeaveBookings(businessId: string, leaveId: string | null) {
  return useQuery({
    enabled: Boolean(leaveId),
    queryKey: [...leaveKey(businessId), 'bookings', leaveId],
    queryFn: async (): Promise<LeaveBooking[]> => {
      const { data, error } = await supabase.rpc('leave_bookings', { p_id: leaveId! });
      if (error) throw error;
      return (data ?? []) as LeaveBooking[];
    },
  });
}

export function useLeaveReport(businessId: string, branchId: string, month: MonthKey) {
  return useQuery({
    queryKey: ['reports', branchId, 'leave', month],
    queryFn: () => fetchLeaveReport(branchId, month),
  });
}

export async function fetchLeaveReport(branchId: string, month: MonthKey): Promise<LeaveReportRow[]> {
  const { data, error } = await supabase.rpc('report_leave', { p_branch: branchId, p_month: month });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...r,
    key: r.key as StarterKey | null,
    month_days: num(r.month_days),
    year_days: num(r.year_days),
    allowance: numOrNull(r.allowance),
    remaining: numOrNull(r.remaining),
    unpaid_days: num(r.unpaid_days),
  }));
}

/** After any leave change: the leave screens, and what leave changes (attendance, Home, booking times, pay). */
function useInvalidateLeave(businessId: string, branchId: string) {
  const client = useQueryClient();
  return () => {
    for (const queryKey of [leaveKey(businessId), keys.attendance(branchId), keys.dashboard(branchId), keys.payroll(businessId), ['slots', branchId], ['reports', branchId]]) {
      void client.invalidateQueries({ queryKey });
    }
  };
}

export interface LeaveInput {
  leave_type_id: string;
  start_date: BusinessDate;
  end_date: BusinessDate;
  half: LeaveHalf | null;
  note: string | null;
}

/** The answer to adding or approving leave: the person's bookings on those days, to move. */
interface WithBookings {
  id: string;
  bookings: LeaveBooking[];
}

export function useRequestLeave(businessId: string, branchId: string) {
  const done = useInvalidateLeave(businessId, branchId);
  return useMutation({
    mutationFn: async (input: LeaveInput) => {
      const { data, error } = await supabase.rpc('request_leave', { p: asJson({ ...input, business_id: businessId }) });
      if (error) throw error;
      return data as string;
    },
    onSuccess: done,
  });
}

export function useAddLeave(businessId: string, branchId: string) {
  const done = useInvalidateLeave(businessId, branchId);
  return useMutation({
    mutationFn: async (input: LeaveInput & { employee_id: string; pay: LeavePay }) => {
      const { data, error } = await supabase.rpc('add_leave', { p: asJson(input) });
      if (error) throw error;
      return data as unknown as WithBookings;
    },
    onSuccess: done,
  });
}

export function useDecideLeave(businessId: string, branchId: string) {
  const done = useInvalidateLeave(businessId, branchId);
  return useMutation({
    mutationFn: async (input: { id: string; approve: boolean; pay?: LeavePay; note?: string }) => {
      const { data, error } = await supabase.rpc('decide_leave', {
        p_id: input.id,
        p_approve: input.approve,
        p_pay: input.pay,
        p_note: input.note || undefined,
      });
      if (error) throw error;
      return data as unknown as WithBookings;
    },
    onSuccess: done,
  });
}

export function useChangeLeavePay(businessId: string, branchId: string) {
  const done = useInvalidateLeave(businessId, branchId);
  return useMutation({
    mutationFn: async (input: { id: string; pay: LeavePay }) => {
      const { error } = await supabase.rpc('change_leave_pay', { p_id: input.id, p_pay: input.pay });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

/** Withdraw one's own request, or (owner, manager) cancel a leave. */
export function useCancelLeave(businessId: string, branchId: string) {
  const done = useInvalidateLeave(businessId, branchId);
  return useMutation({
    mutationFn: async (input: { id: string; reason?: string }) => {
      const { error } = await supabase.rpc('cancel_leave', { p_id: input.id, p_reason: input.reason || undefined });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export function useSaveLeaveType(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id?: string; name: string; pay: LeavePay; counts: LeaveCounts; active?: boolean }) => {
      const { data, error } = await supabase.rpc('save_leave_type', { p: asJson({ ...input, business_id: businessId }) });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: leaveKey(businessId) }),
  });
}

export function useSetLeaveYear(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (from: 'january' | 'joining') => {
      const { error } = await supabase.rpc('set_leave_year', { p_business: businessId, p_from: from });
      if (error) throw error;
    },
    // The screen reloads the salon (its leave year is on the salon's row).
    onSuccess: () => void client.invalidateQueries({ queryKey: leaveKey(businessId) }),
  });
}

/** Days per year for one person and type (null: not counted), and this leave year's change by hand. */
export function useSetLeaveAllowance(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { employee_id: string; leave_type_id: string; days: number | null; adjust: number }) => {
      const { error } = await supabase.rpc('set_leave_allowance', {
        p_employee: input.employee_id,
        p_type: input.leave_type_id,
        // A null clears the days per year; the generated types do not allow null here.
        p_days: input.days as number,
        p_adjust: input.adjust,
      });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: leaveKey(businessId) }),
  });
}
