/**
 * Terms and consent records (still-open brief of 29 Nov 2026, Part 3.4). Signing up accepts the terms of the day; when
 * the terms change, an owner accepts again at their next sign-in. WhatsApp messages and marketing emails from Saloqo
 * are each a yes or no the owner changes in Profile. The server keeps every answer, with its time, and never changes
 * one.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export interface MyConsents {
  /** The date of the current terms (YYYY-MM-DD). */
  terms_version: string;
  accepted_version: string | null;
  accepted_at: string | null;
  needs_terms: boolean;
  /** The number Saloqo may message on WhatsApp (given at sign-up or in setup); none: no WhatsApp choice. */
  whatsapp_phone: string | null;
  whatsapp_ok: boolean;
  whatsapp_at: string | null;
  marketing_ok: boolean;
  marketing_at: string | null;
}

const mineKey = ['consents', 'mine'] as const;

export function useMyConsents(enabled = true) {
  return useQuery({
    queryKey: mineKey,
    enabled,
    queryFn: async (): Promise<MyConsents> => {
      const { data, error } = await supabase.rpc('my_consents');
      if (error) throw error;
      return data as unknown as MyConsents;
    },
    staleTime: 5 * 60_000,
  });
}

/** The terms shown, accepted; the two ticks only when they differ from what was saved (null leaves them). */
export function useAcceptTerms() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { version: string; whatsapp: boolean | null; marketing: boolean | null }) => {
      const { data, error } = await supabase.rpc('accept_terms', {
        p_version: v.version,
        ...(v.whatsapp === null ? {} : { p_whatsapp: v.whatsapp }),
        ...(v.marketing === null ? {} : { p_marketing: v.marketing }),
      });
      if (error) throw error;
      return data as unknown as MyConsents;
    },
    onSuccess: (data) => client.setQueryData(mineKey, data),
    // The terms changed while the sheet was open: show the new date.
    onError: () => void client.invalidateQueries({ queryKey: mineKey }),
  });
}

export function useSetConsent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { kind: 'whatsapp' | 'marketing'; granted: boolean }) => {
      const { data, error } = await supabase.rpc('set_my_consent', { p_kind: v.kind, p_granted: v.granted });
      if (error) throw error;
      return data as unknown as MyConsents;
    },
    onSuccess: (data) => client.setQueryData(mineKey, data),
  });
}

/** "Last updated" of each page (YYYY-MM-DD), for anyone; apart from "accept again since" (owner, 30 Dec 2026). */
export function useLegalDates() {
  return useQuery({
    queryKey: ['consents', 'legal-dates'],
    queryFn: async (): Promise<{ terms: string; privacy: string }> => {
      const { data, error } = await supabase.rpc('legal_dates');
      if (error) throw error;
      return data as unknown as { terms: string; privacy: string };
    },
    staleTime: 10 * 60_000,
  });
}
