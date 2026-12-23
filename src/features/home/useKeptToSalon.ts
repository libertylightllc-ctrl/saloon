/**
 * The customer's packages and memberships that can't be used at a home visit (Release 4: each keeps the rule it was sold
 * with). Read only for a home visit; the database refuses them too.
 */
import { useQuery } from '@tanstack/react-query';

import type { CustomerBenefits } from '@/features/prepaid/balances';
import { supabase } from '@/lib/supabase';

/** Null away from a home visit: everything can be used. */
export function useKeptToSalon(
  benefits: CustomerBenefits | null,
  atHome: boolean,
): ReadonlySet<string> | null {
  const packages = (benefits?.packages ?? []).map((p) => p.id);
  const memberships = (benefits?.memberships ?? []).map((m) => m.id);
  const query = useQuery({
    enabled: atHome && packages.length + memberships.length > 0,
    queryKey: ['kept-to-salon', packages, memberships],
    queryFn: async (): Promise<string[]> => {
      const [p, m] = await Promise.all([
        supabase.from('customer_packages').select('id').in('id', packages).eq('at_home', false),
        supabase
          .from('customer_memberships')
          .select('id')
          .in('id', memberships)
          .eq('at_home', false),
      ]);
      if (p.error) throw p.error;
      if (m.error) throw m.error;
      return [...p.data, ...m.data].map((x) => x.id);
    },
  });
  return atHome ? new Set(query.data ?? []) : null;
}

/** What is left to use: everything but those. */
export function usableAtHome<B extends Pick<CustomerBenefits, 'packages' | 'memberships'>>(
  benefits: B,
  kept: ReadonlySet<string> | null,
): B {
  if (!kept || kept.size === 0) return benefits;
  return {
    ...benefits,
    packages: benefits.packages.filter((p) => !kept.has(p.id)),
    memberships: benefits.memberships.filter((m) => !kept.has(m.id)),
  };
}
