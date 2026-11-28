/**
 * Console → Accounts → No salon (owner's brief C7): people who signed up but never set up a salon, a setup reminder in
 * their language, and "Delete account" (30 days after sign-up at the earliest; a warning email first, deleted 7 days
 * after it unless they come back). Checked on the server (platform owners only) and written to Changes there.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { allPages } from '@/lib/allPages';
import { supabase } from '@/lib/supabase';

export interface NoSalonAccount {
  user_id: string;
  email: string;
  name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  language: string;
  reminded_at: string | null;
  reminders: number;
  /** Set while a deletion is asked for: when the account goes, unless they sign in or set up a salon first. */
  delete_on: string | null;
  delete_reason: string | null;
  platform_owner: boolean;
}

/** Days from sign-up before "Delete account" is offered (the server checks it too). */
export const DELETE_AFTER_DAYS = 30;

export function useNoSalonAccounts() {
  return useQuery({
    queryKey: ['platform', 'no-salon'],
    queryFn: async (): Promise<NoSalonAccount[]> =>
      (await allPages((from, to) => supabase.rpc('admin_no_salon_accounts').range(from, to))) as NoSalonAccount[],
  });
}

type Action = { action: 'remind'; user: string } | { action: 'delete'; user: string; reason: string } | { action: 'keep'; user: string };

export function useNoSalonAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: Action) => {
      const { error } =
        v.action === 'remind'
          ? await supabase.rpc('admin_setup_reminder', { p_user: v.user })
          : v.action === 'delete'
            ? await supabase.rpc('admin_delete_account', { p_user: v.user, p_reason: v.reason.trim() })
            : await supabase.rpc('admin_keep_account', { p_user: v.user });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}
