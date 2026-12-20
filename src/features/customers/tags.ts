/**
 * What a row shows beside a customer's name (Release 3.1, H 27 and 30): her number and her Member badge. The rows on a
 * screen ask together (one request for the badges, one for the numbers: batch.ts), and each answer is kept per
 * customer under the customer book's key, so the badge follows a sale, a pause or a cancellation (useLiveSync).
 */
import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { can } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

import { batchLoader } from './batch';
import type { MemberStatus } from './memberTone';

const memberLoader = batchLoader<MemberStatus>(async (branchId, ids) => {
  const { data, error } = await supabase.rpc('customer_member_status', {
    p_branch: branchId,
    p_ids: ids,
  });
  if (error) throw error;
  return new Map(((data ?? []) as unknown as MemberStatus[]).map((s) => [s.customer_id, s]));
});

/** Numbers come from the customer book itself (who may edit customers reads it; a stylist's rows show none). */
const numberLoader = batchLoader<number>(async (businessId, ids) => {
  const { data, error } = await supabase
    .from('customers')
    .select('id, number')
    .eq('business_id', businessId)
    .in('id', ids);
  if (error) throw error;
  return new Map(data.filter((c) => c.number !== null).map((c) => [c.id, c.number as number]));
});

const STALE = 60_000;

/** The distinct ids, stable while the same customers are on screen. */
function useIds(ids: readonly (string | null | undefined)[]): string[] {
  const joined = [...new Set(ids.filter((id): id is string => Boolean(id)))].join(',');
  return useMemo(() => (joined ? joined.split(',') : []), [joined]);
}

/** The Member badge of each customer on screen who has a membership (none for the others). */
export function useMemberStatus(
  branchId: string,
  ids: readonly (string | null | undefined)[],
): Map<string, MemberStatus> {
  const { business, role } = useWorkspace();
  const list = useIds(ids);
  const allowed = can(role, 'viewCustomers');
  return useQueries({
    queries: list.map((id) => ({
      queryKey: [...keys.customers(business.id), 'member', branchId, id],
      queryFn: () => memberLoader(branchId, id),
      enabled: allowed,
      staleTime: STALE,
    })),
    combine: (results) => {
      const found = new Map<string, MemberStatus>();
      results.forEach((r) => {
        if (r.data) found.set(r.data.customer_id, r.data);
      });
      return found;
    },
  });
}

/** Customer numbers for rows that carry only the customer's id (queue, calendar). */
export function useCustomerNumbers(
  ids: readonly (string | null | undefined)[],
): Map<string, number> {
  const { business, role } = useWorkspace();
  const list = useIds(ids);
  const allowed = can(role, 'manageCustomers');
  return useQueries({
    queries: list.map((id) => ({
      queryKey: [...keys.customers(business.id), 'number', id],
      queryFn: async () => ({ id, number: await numberLoader(business.id, id) }),
      enabled: allowed,
      staleTime: Infinity,
    })),
    combine: (results) => {
      const found = new Map<string, number>();
      results.forEach((r) => {
        if (r.data?.number) found.set(r.data.id, r.data.number);
      });
      return found;
    },
  });
}

/** One customer's number and badge (a queue row, the visit panel, a calendar visit). */
export function useCustomerTag(branchId: string, customerId: string | null | undefined) {
  const ids = customerId ? [customerId] : [];
  const member = useMemberStatus(branchId, ids);
  const numbers = useCustomerNumbers(ids);
  return {
    number: customerId ? (numbers.get(customerId) ?? null) : null,
    member: customerId ? (member.get(customerId) ?? null) : null,
  };
}
