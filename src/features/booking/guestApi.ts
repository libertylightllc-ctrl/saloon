/** Group bookings on the booking page (Release 7 A-2): the times that fit every guest, and one booking for them all. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { withoutNames, type GroupAsk } from '@/features/groups/api';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import { PAGE } from './page';

/** `date` null: something is still missing, so nothing is asked. */
export function useOnlineGuestTimes(slug: string, date: BusinessDate | null, ask: GroupAsk) {
  const wanted = withoutNames(ask);
  return useQuery({
    enabled: date !== null,
    queryKey: ['booking-slots', slug, date, 'guests', wanted],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('public_guest_times', { p: asJson({ slug, date, ...wanted }) });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface BookGuestsInput extends GroupAsk {
  starts_at: string;
  name: string;
  phone: string;
  notes: string;
  language: string;
  policy?: string;
}

export function useBookGuests(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: BookGuestsInput) => {
      const { data, error } = await supabase.rpc('public_book_guests', { p: asJson({ slug, page: PAGE, ...input }) });
      if (error) throw error;
      return data as unknown as { token: string; scheduled_at: string };
    },
    // A time just taken by someone else disappears from the list; so does a choice the salon has just switched off.
    onError: () => {
      void client.invalidateQueries({ queryKey: ['booking-slots', slug] });
      void client.invalidateQueries({ queryKey: ['booking-page', slug] });
    },
  });
}
