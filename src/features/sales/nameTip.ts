/** Tips nobody was chosen for (before 25 Dec 2026, or an older app): the owner gives each to the person who earned it, and can move it until it is paid out. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate } from '@/lib/dates';
import type { Minor } from '@/lib/money';
import { supabase } from '@/lib/supabase';

export interface UnnamedTip {
  sale_id: string;
  receipt_no: string | null;
  number: number;
  business_date: BusinessDate;
  /** What is left of it after refunds. */
  left_minor: Minor;
  /** Who did the most on that sale. */
  suggested_id: string | null;
}

export function useUnnamedTips(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.closing(branchId), 'unnamed-tips'],
    queryFn: async (): Promise<UnnamedTip[]> => {
      const { data, error } = await supabase.rpc('unnamed_tips', { p_branch: branchId });
      if (error) throw error;
      return (data ?? []).map((x) => ({ ...x, left_minor: Number(x.left_minor) }));
    },
  });
}

export interface TipPerson {
  id: string;
  full_name: string;
  active: boolean;
}

/** What the database calls a person whose data was deleted on request (admin_person_erase, migration 150); no tip can be theirs. */
const ERASED = 'Former staff member';

/** Everyone who works or worked at the branch, today's team first: an old tip may belong to someone who has left. */
export function useTipPeople(branchId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['employees', branchId, 'for-tips'],
    queryFn: async (): Promise<TipPerson[]> => {
      const { data, error } = await supabase
        .from('employees')
        .select('id, full_name, active')
        .eq('branch_id', branchId)
        .order('active', { ascending: false })
        .order('full_name');
      if (error) throw error;
      return data.filter((x) => x.active || x.full_name !== ERASED);
    },
  });
}

/** Writes only whose the tip is; the sale's amounts and its receipt stay as they are, and the history keeps the change. */
export function useNameTip(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { saleId: string; employeeId: string }) => {
      const { error } = await supabase.rpc('name_sale_tip', { p_sale: input.saleId, p_employee: input.employeeId });
      if (error) throw error;
    },
    onSettled: (_data, _error, input) => {
      for (const queryKey of [keys.sale(input.saleId), keys.closing(branchId), ['payroll'], ['accounts', businessId], ['reports', branchId]]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}
