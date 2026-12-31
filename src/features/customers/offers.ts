/** Offers only to customers who said yes, with the day of the yes (The Safe Way). On together with the new Privacy page. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';

export interface Offers {
  marketing_opt_in: boolean;
  offers_yes_on: string | null;
  offers_stopped_on: string | null;
}
/** A yes without its day counts as not asked: nobody can show when it was. */
export const offersState = (c: Offers): 'yes' | 'stopped' | 'notAsked' =>
  c.marketing_opt_in && c.offers_yes_on ? 'yes' : !c.marketing_opt_in && c.offers_stopped_on ? 'stopped' : 'notAsked';

/** Is the day of a yes kept already? */
export function useOffersDay(): boolean {
  return (
    useQuery({
      queryKey: ['offers-day'],
      staleTime: 60 * 60 * 1000,
      queryFn: async () => {
        const { data, error } = await supabase.from('platform_settings').select('offers_day_on').maybeSingle();
        if (error) throw error;
        return data?.offers_day_on === true;
      },
    }).data === true
  );
}

/** Who saved the yes. */
export function useMemberName(id: string | null) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: ['member-name', id],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from('members').select('display_name').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data?.display_name ?? null;
    },
  }).data;
}

export function useSetOffers(customerId: string) {
  const { business, branch } = useWorkspace();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (yes: boolean) => {
      const { error } = await supabase.rpc('set_offers', { p_branch: branch.id, p_customer: customerId, p_yes: yes });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.customers(business.id) }),
  });
}
