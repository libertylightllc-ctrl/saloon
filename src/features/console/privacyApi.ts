/**
 * Console → Settings → Data (still-open brief of 29 Nov 2026, Part 3.3): how long a closed salon's data is kept before
 * it is deleted (with a warning email 30 days before), and where the data is stored. Changed with a reason; the server
 * checks it and writes it to Changes.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export interface DataSettings {
  retention_months: number;
  region: string;
  /** Closed salons (the demo salons left out). */
  closed: number;
  /** Salons whose data is waiting to be deleted, and the first day one goes. */
  waiting: number;
  next_delete_on: string | null;
}

const dataKey = ['platform', 'data-settings'] as const;

export function useDataSettings() {
  return useQuery({
    queryKey: dataKey,
    queryFn: async (): Promise<DataSettings> => {
      const { data, error } = await supabase.rpc('admin_data_settings');
      if (error) throw error;
      return data as unknown as DataSettings;
    },
  });
}

export function useSetRetention() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { months: number; reason: string }) => {
      const { error } = await supabase.rpc('admin_set_retention', { p_months: v.months, p_reason: v.reason.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** "12" → 12; null unless a whole number of months from 3 to 120. */
export function retentionMonths(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= 3 && n <= 120 ? n : null;
}

/** The current terms and how many accounts (owners, not staff logins) accepted them (Part 3.4). */
export interface TermsSettings {
  terms_version: string;
  accounts: number;
  accepted: number;
}

export function useAdminTerms() {
  return useQuery({
    queryKey: ['platform', 'terms'],
    queryFn: async (): Promise<TermsSettings> => {
      const { data, error } = await supabase.rpc('admin_terms');
      if (error) throw error;
      return data as unknown as TermsSettings;
    },
  });
}

/** New terms from this date: every owner accepts them at their next sign-in. */
export function useSetTermsVersion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { version: string; reason: string }) => {
      const { error } = await supabase.rpc('admin_set_terms_version', { p_version: v.version, p_reason: v.reason.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export type ConsentKind = 'terms' | 'whatsapp' | 'marketing';
export type ConsentSource = 'sign_up' | 'sign_in' | 'profile' | 'setup';

/** A salon owner's records: the terms accepted, their two choices now, and the last 20 answers. */
export interface OwnerConsents {
  name: string;
  terms_version: string;
  accepted_version: string | null;
  accepted_at: string | null;
  needs_terms: boolean;
  whatsapp_phone: string | null;
  whatsapp_ok: boolean;
  whatsapp_at: string | null;
  marketing_ok: boolean;
  marketing_at: string | null;
  history: { kind: ConsentKind; granted: boolean; version: string | null; source: ConsentSource; created_at: string }[];
}

export function useSalonConsents(businessId: string) {
  return useQuery({
    queryKey: ['platform', 'consents', businessId],
    queryFn: async (): Promise<OwnerConsents[]> => {
      const { data, error } = await supabase.rpc('admin_salon_consents', { p_business: businessId });
      if (error) throw error;
      return (data ?? []) as unknown as OwnerConsents[];
    },
  });
}
