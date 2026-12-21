/**
 * Help A to Z, Part 5: the setup checks that fail at the branch open now, for this login's role
 * (help_setup_checks, migration 180). Signed-in only; visitors get no checks.
 */
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export const setupChecksKey = (branchId: string) => ['help-setup-checks', branchId] as const;

export function useSetupChecks(branchId: string | undefined) {
  return useQuery({
    queryKey: setupChecksKey(branchId ?? ''),
    enabled: Boolean(branchId),
    staleTime: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.rpc('help_setup_checks', { p_branch: branchId! });
      if (error) throw error;
      return (data ?? []) as string[];
    },
  });
}
