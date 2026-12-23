/**
 * Commission by month and by day, and "Mark Commission Paid" (22 Dec 2026, on every plan): one person and one month,
 * never twice, here or in a pay run (migration 183). Owner and accountant mark it paid; only the owner undoes it. A
 * stylist gets their own lines only.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { shiftBusinessDate, shiftMonth, type BusinessDate, type MonthKey } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export interface MonthLine {
  employee_id: string;
  full_name: string;
  active: boolean;
  commission_minor: number;
  paid_minor: number;
  payment_id: string | null;
  paid_on: BusinessDate | null;
  paid_method: 'cash' | 'bank' | null;
  /** Part of an approved pay run. */
  in_payroll: boolean;
  can_pay: boolean;
}

export interface DayLine {
  employee_id: string;
  full_name: string;
  day: BusinessDate;
  sales_minor: number;
  commission_minor: number;
}

const key = (businessId: string, branchId: string) =>
  [...keys.payroll(businessId), 'commission', branchId] as const;

export function useCommissionMonth(
  businessId: string,
  branchId: string,
  month: MonthKey,
  enabled = true,
) {
  return useQuery({
    enabled,
    queryKey: [...key(businessId, branchId), 'month', month],
    refetchOnMount: 'always',
    queryFn: async (): Promise<MonthLine[]> => {
      const { data, error } = await supabase.rpc('commission_month', {
        p_branch: branchId,
        p_month: month,
      });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        commission_minor: Number(r.commission_minor),
        paid_minor: Number(r.paid_minor),
        paid_on: r.paid_on as BusinessDate | null,
        paid_method: r.paid_method as MonthLine['paid_method'],
      }));
    },
  });
}

export function useCommissionDays(
  businessId: string,
  branchId: string,
  month: MonthKey,
  enabled = true,
) {
  return useQuery({
    enabled,
    queryKey: [...key(businessId, branchId), 'days', month],
    refetchOnMount: 'always',
    queryFn: async (): Promise<DayLine[]> => {
      const { data, error } = await supabase.rpc('commission_by_day', {
        p_branch: branchId,
        p_from: `${month}-01`,
        p_to: shiftBusinessDate(`${shiftMonth(month, 1)}-01` as BusinessDate, -1),
      });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        day: r.day as BusinessDate,
        sales_minor: Number(r.sales_minor),
        commission_minor: Number(r.commission_minor),
      }));
    },
  });
}

/** What a commission payment changes: pay, the drawer, Home, the books and the reports. */
function useAfterPayment(businessId: string, branchId: string) {
  const client = useQueryClient();
  return () =>
    Promise.all(
      [
        keys.payroll(businessId),
        keys.closing(branchId),
        keys.dashboard(branchId),
        ['accounts', businessId],
        ['reports', branchId],
      ].map((queryKey) => client.invalidateQueries({ queryKey })),
    );
}

export function useMarkCommissionPaid(businessId: string, branchId: string) {
  const after = useAfterPayment(businessId, branchId);
  return useMutation({
    mutationFn: async (p: { employee: string; month: MonthKey; method: 'cash' | 'bank' }) => {
      const { error } = await supabase.rpc('mark_commission_paid', {
        p_employee: p.employee,
        p_period: p.month,
        p_method: p.method,
      });
      if (error) throw error;
    },
    onSettled: after,
  });
}

export function useUndoCommissionPaid(businessId: string, branchId: string) {
  const after = useAfterPayment(businessId, branchId);
  return useMutation({
    mutationFn: async (p: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('undo_commission_paid', {
        p_id: p.id,
        p_reason: p.reason,
      });
      if (error) throw error;
    },
    onSettled: after,
  });
}

/** Days grouped under their date, newest first, as the database orders them. */
export function byDay(rows: readonly DayLine[]): { day: BusinessDate; rows: DayLine[] }[] {
  const groups: { day: BusinessDate; rows: DayLine[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last?.day === r.day) last.rows.push(r);
    else groups.push({ day: r.day, rows: [r] });
  }
  return groups;
}
