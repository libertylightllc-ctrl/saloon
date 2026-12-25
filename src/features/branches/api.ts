/** A salon's branches (full update, Phase 6 f): the list, adding one (owner) and opening another. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSession } from '@/features/auth/session';
import { starterNamesFor } from '@/features/setup/starterNames';
import { planKey } from '@/features/plan/api';
import { i18n } from '@/lib/i18n';
import { asJson, supabase } from '@/lib/supabase';
import type { Mode } from '@/theme';

export interface BranchRow {
  id: string;
  name: string;
  mode: Mode;
  address: string | null;
}

const branchesKey = (businessId: string) => ['branches', businessId] as const;

export function useBranches(businessId: string) {
  return useQuery({
    queryKey: branchesKey(businessId),
    queryFn: async (): Promise<BranchRow[]> => {
      const { data, error } = await supabase
        .from('branches')
        .select('id, name, mode, address')
        .eq('business_id', businessId)
        .order('created_at');
      if (error) throw error;
      return (data ?? []) as BranchRow[];
    },
  });
}

export interface NewBranch {
  name: string;
  mode: Mode;
  address: string;
  phone: string;
}

/**
 * Owner only (the server checks): the first branch's settings, a stock line per item, its own sale numbers. A pet
 * grooming branch also gets the pet services to start with, in the owner's language, when the salon has none yet.
 */
export function useCreateBranch(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: NewBranch) => {
      const { data, error } = await supabase.rpc('create_branch', { p: { business_id: businessId, ...v } });
      if (error) throw error;
      const id = data as unknown as string;
      // The branch is made by now: if only this part fails, the owner adds services by hand rather than a second branch.
      if (v.mode === 'pets') await supabase.rpc('start_pet_services', { p_branch: id, p_names: asJson(starterNamesFor(i18n.language) ?? {}) });
      return id;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: branchesKey(businessId) });
      void client.invalidateQueries({ queryKey: planKey(businessId) });
    },
  });
}

/** Opens another branch the person works at: the whole app follows it (the session's branch). */
export function useSwitchBranch() {
  const { reload } = useSession();
  return useMutation({
    mutationFn: async (branchId: string) => {
      const { error } = await supabase.rpc('set_my_branch', { p_branch: branchId });
      if (error) throw error;
      await reload();
    },
  });
}
