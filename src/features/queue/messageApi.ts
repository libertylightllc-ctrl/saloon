/**
 * Release 1: booking messages on WhatsApp from the salon's own phone (wa.me; no WhatsApp Business account). The
 * message is made in the customer's language, so that language's words are loaded first. "Sent" records who opened
 * WhatsApp with the message and when: Saloqo cannot see whether they then pressed send.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking, Platform, Share } from 'react-native';

import { brand } from '@/config/brand';
import { keys } from '@/features/live/useLiveSync';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { i18n, loadLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

import {
  bookingMessageText,
  messageLanguage,
  whatsAppUrl,
  type BookingMessageContext,
  type MessageKind,
} from './bookingMessage';

export const messageKey = (id: string) => ['booking-message', id] as const;
export const tomorrowKey = (branchId: string) => ['tomorrow-bookings', branchId] as const;

/** What the message needs (and the private link, made now for an older booking). */
export function useBookingMessage(id: string | null | undefined) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: messageKey(id ?? ''),
    queryFn: async (): Promise<BookingMessageContext> => {
      const [{ data, error }, home] = await Promise.all([
        supabase.rpc('booking_message', { p_id: id! }),
        supabase.from('home_visits').select('address, fee_minor').eq('appointment_id', id!).maybeSingle(),
      ]);
      if (error) throw error;
      if (home.error) throw home.error;
      const ctx = { ...(data as object), home: home.data } as unknown as BookingMessageContext;
      await loadLanguage(messageLanguage(ctx));
      return ctx;
    },
  });
}

/** The message, in the customer's language (its words are loaded by useBookingMessage). */
export function messageFor(ctx: BookingMessageContext, kind: MessageKind): string {
  const language = messageLanguage(ctx);
  return bookingMessageText(ctx, kind, i18n.getFixedT(language), language, brand.website);
}

/** The number wa.me wants, or '' when there is none to send to. */
export const messageNumber = (ctx: BookingMessageContext) => waNumber(ctx.phone, dialCodeOf(ctx.country_code));

export function useSendBookingMessage(branchId: string) {
  const qc = useQueryClient();
  const log = useMutation({
    mutationFn: async ({ ctx, kind }: { ctx: BookingMessageContext; kind: MessageKind }) => {
      const { error } = await supabase.rpc('log_booking_message', {
        p_id: ctx.id,
        p_kind: kind,
        p_language: messageLanguage(ctx),
      });
      if (error) throw error;
    },
    onSettled: (_d, _e, { ctx }) => {
      void qc.invalidateQueries({ queryKey: messageKey(ctx.id) });
      void qc.invalidateQueries({ queryKey: tomorrowKey(branchId) });
    },
  });
  return {
    log,
    /** Opens WhatsApp straight away (in the tap, so browsers allow it), then records the send. */
    send: (ctx: BookingMessageContext, kind: MessageKind) => {
      const to = messageNumber(ctx);
      if (!to) return;
      void Linking.openURL(whatsAppUrl(to, messageFor(ctx, kind)));
      log.mutate({ ctx, kind });
    },
  };
}

/** Copy Message: the clipboard on a computer, the share sheet on a phone. */
export async function copyMessage(text: string): Promise<'copied' | 'shared'> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return 'copied';
  }
  await Share.share({ message: text });
  return 'shared';
}

export interface TomorrowBooking {
  id: string;
  scheduled_at: string;
  customer_name: string | null;
  staff_name: string | null;
  services: string | null;
  has_phone: boolean;
  sent_at: string | null;
  sent_by: string | null;
}

/** Home's "Tomorrow's Bookings": each booked visit and the last message sent for it. */
export function useTomorrowBookings(branchId: string, enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: tomorrowKey(branchId),
    queryFn: async (): Promise<TomorrowBooking[]> => {
      const { data, error } = await supabase.rpc('tomorrow_bookings', { p_branch: branchId });
      if (error) throw error;
      return data as TomorrowBooking[];
    },
  });
}

/** Moves and new bookings change tomorrow's list too. */
export function invalidateBookingLists(qc: ReturnType<typeof useQueryClient>, branchId: string) {
  void qc.invalidateQueries({ queryKey: keys.appointments(branchId) });
  void qc.invalidateQueries({ queryKey: tomorrowKey(branchId) });
}
