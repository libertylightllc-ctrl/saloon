/** The member card's data: the public card behind a link, the staff lookup for a scanned QR, and the staff's link. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { CardAnswer } from './types';

const TOKEN = /^[A-Za-z0-9_-]{24}$/;

/** The card as the customer sees it; always fresh (no sign-in needed). */
export function usePublicCard(token: string) {
  return useQuery({
    queryKey: ['public-card', token],
    queryFn: async (): Promise<CardAnswer> => {
      if (!TOKEN.test(token)) return null;
      const { data, error } = await supabase.rpc('public_card', { p_token: token });
      if (error) throw error;
      return (data as unknown as CardAnswer) ?? null;
    },
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}

/** Someone signed in scanned the QR: the customer's id when they work for her salon, otherwise null. */
export function useCardCustomer(token: string, signedIn: boolean) {
  return useQuery({
    queryKey: ['card-customer', token],
    enabled: signedIn && TOKEN.test(token),
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.rpc('card_customer', { p_token: token });
      if (error) return null;
      return (data as string | null) ?? null;
    },
  });
}

/** The customer's card link (made on first use), for the staff's buttons. */
export function useCustomerCardLink(branchId: string, customerId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['customer-card', customerId],
    enabled,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.rpc('customer_card', {
        p_branch: branchId,
        p_customer: customerId,
      });
      if (error) throw error;
      return data as string;
    },
    staleTime: Infinity,
  });
}

/** "New Card Link": the old link stops working. */
export function useNewCardLink(branchId: string, customerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<string> => {
      const { data, error } = await supabase.rpc('customer_card', {
        p_branch: branchId,
        p_customer: customerId,
        p_new: true,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (token) => {
      client.setQueryData(['customer-card', customerId], token);
      void client.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}
