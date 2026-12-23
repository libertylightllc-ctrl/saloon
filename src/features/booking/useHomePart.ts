/**
 * The booking page's At My Home (Release 4): the address and pin, the travel fee for it, and what still stops the visit.
 * The fee is the database's answer; it is asked again when the services or the pin change.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import {
  draftInput,
  draftReady,
  EMPTY_ADDRESS,
  type AddressDraft,
} from '@/features/home/AddressForm';
import type { Pin } from '@/features/home/geo';
import type { Place } from '@/features/home/homeBooking';
import { asJson, supabase } from '@/lib/supabase';

import type { BookingPage, BookInput } from './api';

export type HomeQuoteAnswer =
  | { inside: false }
  | {
      inside: true;
      distance_m: number;
      fee_minor: number;
      min_order_minor: number;
      enough: boolean;
    };

function useHomeQuote(slug: string, pin: Pin | null, services: string[], enabled: boolean) {
  return useQuery({
    enabled: enabled && pin !== null && services.length > 0,
    queryKey: ['booking-home-quote', slug, pin?.lat, pin?.lng, [...services].sort().join(',')],
    queryFn: async (): Promise<HomeQuoteAnswer | null> => {
      const { data, error } = await supabase.rpc('public_home_quote', {
        p_slug: slug,
        p_lat: pin!.lat,
        p_lng: pin!.lng,
        p_services: services,
      });
      if (error) throw error;
      return data as unknown as HomeQuoteAnswer | null;
    },
  });
}

/** What the customer must do before picking a time, or null when the visit can be booked. */
export type HomeStop = 'address' | 'pin' | 'outside' | 'below' | 'loading';

export function useHomePart(slug: string, page: BookingPage, services: string[]) {
  const country = page.salon.country_code;
  const offered = Boolean(page.home);
  const onlyHome =
    offered && page.services.length > 0 && page.services.every((s) => s.place === 'home');
  const [place, setPlace] = useState<Place>(onlyHome ? 'home' : 'salon');
  const [draft, setDraft] = useState<AddressDraft>(EMPTY_ADDRESS);
  const [mapFailed, setMapFailed] = useState(false);
  const atHome = offered && place === 'home';
  const quote = useHomeQuote(slug, draft.pin, services, atHome);
  const q = quote.data ?? null;
  const stop: HomeStop | null = !atHome
    ? null
    : !draft.pin
      ? 'pin'
      : q === null
        ? 'loading'
        : !q.inside
          ? 'outside'
          : !q.enough
            ? 'below'
            : draftReady(country, draft)
              ? null
              : 'address';
  const fee = atHome && q?.inside ? Number(q.fee_minor) : 0;
  const input: Pick<BookInput, 'home'> = atHome
    ? { home: { address: asJson(draftInput(country, draft)), fee_minor: fee } }
    : {};
  return {
    offered,
    onlyHome,
    atHome,
    place,
    setPlace,
    draft,
    setDraft,
    mapFailed,
    setMapFailed,
    quote,
    answer: q,
    stop,
    fee,
    input,
  };
}
export type HomePart = ReturnType<typeof useHomePart>;
