import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { starterNamesFor } from '@/features/setup/starterNames';
import type { Tables } from '@/lib/database.types';
import { functionError } from '@/lib/errors';
import { i18n } from '@/lib/i18n';
import { asJson, supabase } from '@/lib/supabase';
import type { Mode } from '@/theme';

export type TeamMember = Tables<'members'> & { employees: Pick<Tables<'employees'>, 'commission_bps' | 'colour'> | null };

export function useTeam(businessId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: keys.team(businessId),
    queryFn: async (): Promise<TeamMember[]> => {
      const { data, error } = await supabase
        .from('members')
        .select('*, employees(commission_bps, colour)')
        .eq('business_id', businessId)
        .order('created_at');
      if (error) throw error;
      return data as unknown as TeamMember[];
    },
  });
}

export interface NewStaffLogin {
  display_name: string;
  username: string;
  password: string;
  role: 'manager' | 'cashier' | 'staff' | 'accountant';
  commission_bps: number;
  colour: string | null;
  /** The person's record in Staff & payroll, when they are already on the staff list. */
  employee_id?: string;
}

export function useCreateStaffLogin(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewStaffLogin) => {
      const { data, error } = await supabase.functions.invoke('create-staff-login', {
        body: { ...input, business_id: businessId, branch_id: branchId },
      });
      if (error) throw await functionError(error);
      return data as { member_id: string; username: string };
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.team(businessId) });
      void client.invalidateQueries({ queryKey: ['employees', branchId] });
    },
  });
}

export function useManageStaffLogin(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: { member_id: string } & ({ action: 'reset_password'; password: string } | { action: 'set_active'; active: boolean }),
    ) => {
      const { error } = await supabase.functions.invoke('manage-staff-login', { body: input });
      if (error) throw await functionError(error);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.team(businessId) }),
  });
}

export function useUpdateBranch(branchId: string) {
  return useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const { error } = await supabase.rpc('update_branch', { p_branch: branchId, p: asJson(patch) });
      if (error) throw error;
    },
  });
}

/** Branch Settings → Reminder Note (Release 1): the owner's line at the end of every booking message; '' removes it. */
export function useSetReminderNote(branchId: string) {
  return useMutation({
    mutationFn: async (note: string) => {
      const { error } = await supabase.rpc('set_reminder_note', { p_branch: branchId, p_note: note });
      if (error) throw error;
    },
  });
}

/** Whether the salon's country can still change: nothing recorded in the books yet. Owner. */
export function useCountryChangeAllowed(businessId: string) {
  return useQuery({
    queryKey: ['country-change-allowed', businessId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('country_change_allowed', { p_business: businessId });
      if (error) throw error;
      return Boolean(data);
    },
  });
}

/** A new country with its currency, time zone and tax; amounts already typed in are converted roughly. */
export function useChangeCountry(businessId: string) {
  return useMutation({
    mutationFn: async (input: {
      country_code: string;
      currency: string;
      timezone: string;
      tax_name: string;
      tax_rate_bps: number;
      tax_inclusive: boolean;
      tax_id_label: string;
    }) => {
      const { error } = await supabase.rpc('change_country', { p: asJson({ ...input, business_id: businessId }) });
      if (error) throw error;
    },
  });
}

export function useSetBranchMode(branchId: string) {
  return useMutation({
    mutationFn: async (mode: Mode) => {
      const { error } = await supabase.rpc('set_branch_mode', { p_branch: branchId, p_mode: mode });
      if (error) throw error;
      if (mode !== 'pets') return;
      // The pet services to start with, in the owner's language; nothing when the salon already has one.
      const starter = await supabase.rpc('start_pet_services', { p_branch: branchId, p_names: asJson(starterNamesFor(i18n.language) ?? {}) });
      if (starter.error) throw starter.error;
    },
  });
}

export function useSetOpeningCash(branchId: string) {
  return useMutation({
    mutationFn: async (amount: number) => {
      const { error } = await supabase.rpc('set_opening_cash', { p_branch: branchId, p_amount: amount });
      if (error) throw error;
    },
  });
}
