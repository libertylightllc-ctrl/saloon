/** The customer list, a page at a time, for salons with thousands of customers. */
import { useInfiniteQuery } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';

import { customerForNumber, customerSearch, putFirst, type Customer } from './api';

export const CUSTOMER_PAGE = 50;

/** A typed customer number ("C-0042", "42") puts that customer first on the first page (a merged one's: the kept one). */
export function useCustomerPages(
  businessId: string,
  search: string,
  enabled = true,
  branchId?: string,
) {
  const term = search.trim();
  return useInfiniteQuery({
    enabled,
    queryKey: [...keys.customers(businessId), 'pages', term, branchId ?? ''],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<Customer[]> => {
      let query = supabase.from('customers').select('*').eq('business_id', businessId);
      const find = term ? customerSearch(term) : null;
      if (find) query = query.or(find.or);
      const { data, error } = await query
        .order('last_visit_at', { ascending: false, nullsFirst: false })
        .order('name')
        .order('id')
        .range(pageParam, pageParam + CUSTOMER_PAGE - 1);
      if (error) throw error;
      if (pageParam > 0 || !find || find.number === null) return data;
      return putFirst(data, await customerForNumber(branchId, find.number, data));
    },
    getNextPageParam: (last, pages) =>
      last.length < CUSTOMER_PAGE ? undefined : pages.length * CUSTOMER_PAGE,
  });
}
