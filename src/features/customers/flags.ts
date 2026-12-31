/**
 * Customer flags (Release 7 C-1): "Deposit Required" and "Blocked From Online Booking". The owner and managers set them
 * with a reason and take them off; the front desk sees the flag, never the reason (the server leaves it out). The rows on
 * a screen ask together, as for the Member badge (tags.ts).
 */
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { can, type Role } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

import { batchLoader } from './batch';

export type FlagKind = 'deposit' | 'blocked';
export const FLAG_KINDS: readonly FlagKind[] = ['deposit', 'blocked'];

/** The only reasons there are: no free text about a customer. */
export const FLAG_REASONS = ['missed_visits', 'late_cancellation', 'other'] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];
export const isFlagReason = (r: string | undefined): r is FlagReason => (FLAG_REASONS as readonly string[]).includes(r ?? '');

export interface CustomerFlag {
  customer_id: string;
  kind: FlagKind;
  set_at: string;
  /** Only for the owner and managers. */
  reason?: string;
  set_by?: string | null;
}

/** Missed bookings after which the customer's page offers a flag. */
export const MISSED_ENOUGH = 2;

export const maySetFlags = (role: Role) => role === 'owner' || role === 'manager';

/** The flags of each customer, in one list per customer. */
export function byCustomer(flags: readonly CustomerFlag[]): Map<string, CustomerFlag[]> {
  const found = new Map<string, CustomerFlag[]>();
  for (const f of flags) found.set(f.customer_id, [...(found.get(f.customer_id) ?? []), f]);
  return found;
}

/** Whole days since a flag was set. */
export const flagDays = (setAt: string, now: Date) => Math.max(0, Math.floor((now.getTime() - new Date(setAt).getTime()) / 86_400_000));

const loader = batchLoader<CustomerFlag[]>(async (branchId, ids) => {
  const { data, error } = await supabase.rpc('customer_flags_of', { p_branch: branchId, p_ids: ids });
  if (error) throw error;
  return byCustomer((data ?? []) as unknown as CustomerFlag[]);
});

export function useCustomerFlags(branchId: string, ids: readonly (string | null | undefined)[]): Map<string, CustomerFlag[]> {
  const { business, role } = useWorkspace();
  const list = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const allowed = can(role, 'manageCustomers') && Boolean(branchId);
  return useQueries({
    queries: list.map((id) => ({
      queryKey: [...keys.customers(business.id), 'flags', branchId, id],
      queryFn: async () => ({ id, flags: (await loader(branchId, id)) ?? [] }),
      enabled: allowed,
      staleTime: 60_000,
    })),
    combine: (results) => {
      const found = new Map<string, CustomerFlag[]>();
      results.forEach((r) => {
        if (r.data?.flags.length) found.set(r.data.id, r.data.flags);
      });
      return found;
    },
  });
}

/** Sets a flag (a reason) or takes it off (no reason). */
export function useChangeFlag(customerId: string) {
  const { business, branch } = useWorkspace();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, reason }: { kind: FlagKind; reason: FlagReason | null }) => {
      const who = { p_branch: branch.id, p_customer: customerId, p_kind: kind };
      const { error } = reason === null ? await supabase.rpc('drop_customer_flag', who) : await supabase.rpc('set_customer_flag', { ...who, p_reason: reason });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.customers(business.id) }),
  });
}
