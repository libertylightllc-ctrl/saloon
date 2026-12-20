import { useMutation, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';

/** Notes on a customer's membership (H 32), by whoever edits customers; empty clears them. */
export function useSetMembershipNotes(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; notes: string }) => {
      const { error } = await supabase.rpc('set_membership_notes', {
        p_branch: branchId,
        p_id: input.id,
        p_notes: input.notes.trim(),
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(businessId) }),
  });
}
