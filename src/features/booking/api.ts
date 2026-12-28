/**
 * The salon's online booking link (owner, 2026-10-20): the public page's data, free times, booking and the customer's
 * own booking (open to visitors, migration 55), and the owner's switch. No account and no download for the customer.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { brand } from '@/config/brand';
import { useSession } from '@/features/auth/session';
import type { SpecialNotice } from '@/features/hours/api';
import type { Address } from '@/features/home/address';
import type { AreaRule } from '@/features/home/geo';
import type { AddOnGroup } from '@/features/catalog/addOns';
import type { StaffPrice } from '@/features/catalog/staffPrices';
import type { Json } from '@/lib/database.types';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';
import type { Mode } from '@/theme';
import type { LinkBalances } from './LinkBalances';
import { PAGE } from './page';
import type { PetPageInfo } from './petApi';
import type { PolicyWords } from './policy';

export interface BookingSalon {
  business_name: string;
  branch_name: string;
  mode: Mode;
  address: string | null;
  phone: string | null;
  logo_path: string | null;
  /** The booking page's cover photo and Instagram handle (website brief 5.1); not on a customer's booking page. */
  cover_path?: string | null;
  instagram?: string | null;
  currency: string;
  timezone: string;
  country_code: string;
  cancel_cutoff_hours: number;
}

/** Special Hours on the public pages (22 Dec 2026): the days that take bookings, and what is coming. */
interface BookingHours {
  open_dates?: BusinessDate[];
  /** False until the salon has set its opening hours: then nothing is said about its open days. */
  hours_set?: boolean;
  notices?: SpecialNotice[];
}

export interface BookingService {
  id: string;
  category_id: string;
  name: string;
  price_minor: number;
  duration_min: number | null;
  /** While the salon does home visits: where it is done, and its price and minutes at home. */
  place?: 'salon' | 'home' | 'both';
  home_price_minor?: number;
  home_duration_min?: number | null;
  /** Release 6: a pet service's price and minutes for each size, and what a coat adds. */
  sizes?: { size: string; price_minor: number; duration_min: number; home_price_minor?: number | null; home_duration_min?: number | null }[];
  coats?: { coat: string; extra_minor: number; extra_min: number }[];
  /** Release 7: its add-ons, and the people with a price or time of their own at the salon. */
  options?: AddOnGroup[];
  staff_prices?: StaffPrice[];
}

/** A booked service; Release 7: with the add-ons chosen for it. */
export interface BookedService {
  name: string;
  price_minor: number;
  options?: { name: string; price_minor: number }[];
}

/** Booking Rules (Release 7): only once the salon has saved its own. */
interface BookingRules {
  /** How far ahead a time can be booked, in days. */
  days_ahead?: number;
  min_notice_min?: number;
  /** The salon confirms each booking itself, within this many hours. */
  approve_first?: boolean;
  answer_hours?: number;
  /** A full day offers Join The Waitlist. */
  waitlist?: boolean;
  /** A customer can book for a group of guests. */
  groups?: boolean;
  /** The cancellation policy, in the salon's languages; only while it is on. */
  policy?: PolicyWords[] | null;
}

export interface BookingPage {
  salon: BookingSalon & BookingHours & BookingRules & { open_days: number[]; today: BusinessDate; tax_added: boolean; tax_name: string };
  categories: { id: string; name: string }[];
  services: BookingService[];
  staff: { id: string; name: string }[];
  /** Home visits (Release 4): only while the salon does them. */
  home?: { lat: number; lng: number; areas: AreaRule[] };
  /** Release 6: a pet grooming salon. */
  pets?: PetPageInfo;
}

export interface MyPet {
  id: string;
  name: string;
  status: MyBooking['status'];
  scheduled_at: string;
  ready_at: string | null;
  picked_up_at: string | null;
  staff_name: string | null;
  services: BookedService[];
}

export interface MyBooking {
  status: 'booked' | 'waiting' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';
  scheduled_at: string;
  duration_min: number;
  customer_name: string | null;
  staff_name: string | null;
  services: BookedService[];
  /** Release 7: a request the salon has not confirmed yet, or did not; none on every other booking. */
  approval?: 'waiting' | 'approved' | 'declined' | 'timed_out' | null;
  approval_until?: string | null;
  can_cancel: boolean;
  /** Release 1: Change Time is offered until the same cut-off as a free cancel. */
  can_change: boolean;
  /** Release 4: a visit at the customer's own address. */
  home?: { address: Address; fee_minor: number; on_my_way_at: string | null; arrived_at: string | null };
  /** Release 6: the pets it is for, and whether the link is for several booked together. */
  pets?: MyPet[];
  group?: boolean;
  /** Release 7: a group of guests, on one link. */
  guests?: { id: string; name: string; status: MyBooking['status']; scheduled_at: string; duration_min: number; staff_name: string | null; services: BookedService[] }[];
  /** Release 7 C-1: the cancellation policy that counts for it, and when the customer ticked it (none when the team booked). */
  policy?: { language: string; words: string; ticked_at: string | null };
  /** Release 7 B-1: when Remind Me can still ring; none when it is too late or the salon has yet to confirm. */
  remind?: string[];
  /** Release 3: what the customer has left at the salon (only on this private link). */
  balances?: LinkBalances | null;
  salon: BookingSalon & BookingHours & Pick<BookingRules, 'days_ahead'> & { slug: string | null; open_days: number[]; today: BusinessDate };
}

/** saloqo.com/b/<link>. */
export const bookingUrl = (slug: string) => `${brand.website}/b/${slug}`;

/** The page behind a link; null when the link is unknown or switched off. */
export function useBookingPage(slug: string) {
  return useQuery({
    queryKey: ['booking-page', slug],
    queryFn: async (): Promise<BookingPage | null> => {
      const { data, error } = await supabase.rpc('public_booking_page', { p_slug: slug });
      if (error) throw error;
      return (data as unknown as BookingPage | null) ?? null;
    },
  });
}

/**
 * What a link without a page is (owner's fix list D3, 1 Nov): one the salon used before ('moved', with its current link),
 * one whose salon switched booking off ('off'), or one no salon ever had ('unknown').
 */
export type BookingLinkStatus = { status: 'open' | 'off' | 'unknown' } | { status: 'moved'; link: string };

export function useBookingLinkStatus(slug: string, enabled: boolean) {
  return useQuery({
    queryKey: ['booking-link', slug],
    enabled,
    queryFn: async (): Promise<BookingLinkStatus> => {
      const { data, error } = await supabase.rpc('public_booking_status', { p_slug: slug });
      if (error) throw error;
      return data as unknown as BookingLinkStatus;
    },
  });
}

/** Free start times on a day for the picked services, with anyone (null) or one person. */
export function useBookingSlots(slug: string, date: BusinessDate | null, serviceIds: string[], employeeId: string | null, home = false, addOns: string[] = []) {
  return useQuery({
    enabled: Boolean(date) && serviceIds.length > 0,
    queryKey: ['booking-slots', slug, date, [...serviceIds].sort().join(','), employeeId, home, ...(addOns.length ? [[...addOns].sort().join(',')] : [])],
    queryFn: async () => {
      const ask = {
        p_slug: slug,
        p_date: date!,
        p_services: serviceIds,
        // null: anyone (the generated types cannot say a function argument may be null).
        p_employee: employeeId as string,
        ...(home ? { p_home: true } : {}),
      };
      // Add-ons take time too (Release 7); without any, the same question as always.
      const { data, error } = addOns.length
        ? await supabase.rpc('public_booking_times', { ...ask, p_options: addOns })
        : await supabase.rpc('public_booking_slots', ask);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export interface BookInput {
  service_ids: string[];
  /** Release 7: the add-ons chosen for them. */
  option_ids?: string[];
  employee_id: string | null;
  starts_at: string;
  name: string;
  phone: string;
  notes: string;
  /** The page's language when booked, for reminders (ignored unless one of the app's languages). */
  language?: string;
  /** At the customer's home (Release 4): the address with its pin, and the fee they were shown. */
  home?: { address: Json; fee_minor: number };
  /** Release 7 C-1: the version of the cancellation policy the customer ticked. */
  policy?: string;
}

export function useBook(slug: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: BookInput) => {
      const { data, error } = await supabase.rpc('public_book', { p: asJson({ slug, page: PAGE, ...input }) });
      if (error) throw error;
      return data as unknown as { token: string; scheduled_at: string };
    },
    // A time just taken by someone else disappears from the list.
    // The same for a travel fee the salon has just changed: the new one is shown before booking again.
    onError: () => {
      void client.invalidateQueries({ queryKey: ['booking-slots', slug] });
      void client.invalidateQueries({ queryKey: ['booking-home-quote', slug] });
      void client.invalidateQueries({ queryKey: ['booking-page', slug] });
    },
  });
}

/** The customer's own booking, behind the token in its link; null for an unknown link. */
export function useMyBooking(token: string) {
  return useQuery({
    queryKey: ['my-booking', token],
    queryFn: async (): Promise<MyBooking | null> => {
      if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return null;
      const { data, error } = await supabase.rpc('public_booking', { p_token: token });
      if (error) throw error;
      if (data) return data as unknown as MyBooking;
      // Several pets booked together have one link of their own.
      const group = await supabase.rpc('public_group', { p_token: token });
      if (group.error) throw group.error;
      return group.data ? { ...(group.data as unknown as MyBooking), services: [], staff_name: null, duration_min: 0, group: true } : null;
    },
  });
}

/** The link is for several pets or guests, as useMyBooking found. */
const isGroup = (client: QueryClient, token: string) => client.getQueryData<MyBooking | null>(['my-booking', token])?.group === true;

export function useCancelBooking(token: string) {
  const client = useQueryClient();
  return useMutation({
    /** A pet's or guest's booking: that one only. */
    mutationFn: async (pet: string | void) => {
      const { error } = isGroup(client, token)
        ? await supabase.rpc('public_group_cancel', { p_token: token, ...(pet ? { p_booking: pet } : {}) })
        : await supabase.rpc('public_booking_cancel', { p_token: token });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['my-booking', token] }),
  });
}

/** Change Time: the free times on a day for the same services and person, before the salon's cut-off. */
export function useMoveTimes(token: string, date: BusinessDate | null, guest?: string) {
  const client = useQueryClient();
  return useQuery({
    enabled: Boolean(date),
    queryKey: ['my-booking-times', token, date, ...(guest ? [guest] : [])],
    queryFn: async () => {
      const { data, error } = guest
        ? await supabase.rpc('public_guest_move_times', { p_token: token, p_booking: guest, p_date: date! })
        : isGroup(client, token)
        ? await supabase.rpc('public_group_times', { p_token: token, p_date: date! })
        : await supabase.rpc('public_booking_move_slots', { p_token: token, p_date: date! });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useChangeTime(token: string, guest?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (startsAt: string) => {
      const { data, error } = guest
        ? await supabase.rpc('public_guest_move', { p_token: token, p_booking: guest, p_at: startsAt })
        : isGroup(client, token)
        ? await supabase.rpc('public_group_move', { p_token: token, p_at: startsAt })
        : await supabase.rpc('public_booking_move', { p_token: token, p_at: startsAt });
      if (error) throw error;
      return data as unknown as { scheduled_at: string };
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['my-booking', token] });
      void client.invalidateQueries({ queryKey: ['my-booking-times', token] });
    },
  });
}

/** Owner: the booking page on or off, and its link (made from the salon's name when none is given). */
export function useSetOnlineBooking(branchId: string) {
  const { reload } = useSession();
  return useMutation({
    mutationFn: async (input: { on: boolean; slug?: string }) => {
      const { data, error } = await supabase.rpc('set_online_booking', { p_branch: branchId, p_on: input.on, p_slug: input.slug });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => reload(),
  });
}
