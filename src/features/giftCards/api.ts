/**
 * Gift Cards (Release 3.1, the owner's answer of 20 Dec): every gift card the salon sold, with its customer and its uses.
 * Read straight from the tables; people who sell can read them (gift_cards and gift_card_uses RLS: "sell"). Customers,
 * sales and refunds come through each one's own rules (a part someone may not read comes back empty).
 */
import { useQuery } from '@tanstack/react-query';

import { allPages } from '@/lib/allPages';
import { supabase } from '@/lib/supabase';

import { toGiftCard, type GiftCard } from './list';

/** Every card, newest first, page by page; the list is searched on the device. */
export function useGiftCards(businessId: string) {
  return useQuery({
    queryKey: ['gift-cards', businessId],
    queryFn: async (): Promise<GiftCard[]> => {
      const rows = await allPages((from, to) =>
        supabase
          .from('gift_cards')
          .select(
            'id, code, initial_minor, balance_minor, status, created_at, sale_id, customers(name, phone), gift_card_uses(id, amount_minor, created_at, sale_id, refund_id, sales(number, receipt_no), refunds(sale_id, sales(number, receipt_no)))',
          )
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to),
      );
      return rows.map(toGiftCard);
    },
  });
}
