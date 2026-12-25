/**
 * Gift Cards (Release 3.1, the owner's answer of 20 Dec): every gift card the salon sold, with its customer and its uses.
 * Read straight from the tables; people who sell can read them (gift_cards and gift_card_uses RLS: "sell"). Customers,
 * sales and refunds come through each one's own rules (a part someone may not read comes back empty).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { allPages } from '@/lib/allPages';
import { supabase } from '@/lib/supabase';

import { toGiftCard, type GiftCard } from './list';

const CARD =
  'id, code, initial_minor, balance_minor, status, created_at, sale_id, import_id, old_code, token, from_name, recipient_name, message, expires_on, branch_id, customers(name, phone, language), gift_card_uses(id, amount_minor, created_at, sale_id, refund_id, sales(number, receipt_no), refunds(sale_id, sales(number, receipt_no)))';

/** Every card, newest first, page by page; the list is searched on the device. */
export function useGiftCards(businessId: string) {
  return useQuery({
    queryKey: ['gift-cards', businessId],
    queryFn: async (): Promise<GiftCard[]> => {
      const rows = await allPages((from, to) =>
        supabase
          .from('gift_cards')
          .select(CARD)
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to),
      );
      return rows.map(toGiftCard);
    },
  });
}

/** The cards one sale sold, oldest first: sent on WhatsApp from the sale's own sheet. */
export function useSaleGiftCards(businessId: string, saleId: string | null) {
  return useQuery({
    enabled: Boolean(saleId),
    queryKey: ['gift-cards', businessId, 'sale', saleId],
    queryFn: async (): Promise<GiftCard[]> => {
      const { data, error } = await supabase
        .from('gift_cards')
        .select(CARD)
        .eq('sale_id', saleId!)
        .order('created_at')
        .order('id');
      if (error) throw error;
      return data.map(toGiftCard);
    },
  });
}

/** How many months new gift cards last (null: they never end), and the owner's change to it. */
export function useGiftCardMonths(businessId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['gift-card-months', businessId],
    enabled,
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await supabase
        .from('businesses')
        .select('gift_card_months')
        .eq('id', businessId)
        .single();
      if (error) throw error;
      return data.gift_card_months;
    },
  });
}

export function useSetGiftCardMonths(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (months: number | null) => {
      const { error } = await supabase.rpc('set_gift_card_months', {
        p_business: businessId,
        p_months: months,
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['gift-card-months', businessId] }),
  });
}

/** New Code And Link: the money stays; the old code and link stop working. Returns the new code. */
export function useNewGiftCode(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; reason: string }): Promise<string> => {
      const { data, error } = await supabase.rpc('gift_card_new_code', {
        p_card: input.id,
        p_reason: input.reason,
      });
      if (error) throw error;
      return (data as { code: string }).code;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['gift-cards', businessId] }),
  });
}

/** A later last day, or none (owner). */
export function useExtendGiftCard(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; until: string | null; reason: string }) => {
      const { error } = await supabase.rpc('gift_card_extend', {
        p_card: input.id,
        p_until: input.until,
        p_reason: input.reason,
      });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['gift-cards', businessId] }),
  });
}
