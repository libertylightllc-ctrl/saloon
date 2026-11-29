/**
 * The company behind Saloqo (still-open brief of 29 Nov 2026, Part 1; migration 130): typed into Console → Settings →
 * Company by a platform owner, never written into the code. Anyone reads what the website prints (useSiteCompany);
 * platform owners read and save all of it, the licence date and the TRN too.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { asJson, supabase } from '@/lib/supabase';

/** What the website, the terms, the emails and the app print. Empty strings until a platform owner types them. */
export interface SiteCompany {
  company_name: string;
  company_name_ar: string;
  company_type: string;
  company_authority: string;
  licence_number: string;
  company_address: string;
  company_address_ar: string;
  support_email: string;
  support_phone: string;
  support_hours: string;
}

/** All of it, for Console → Settings → Company and the Overview's licence card. */
export interface CompanyDetails extends SiteCompany {
  licence_expires_on: string | null;
  company_trn: string;
}

export const COMPANY_FIELDS = [
  'company_name',
  'company_name_ar',
  'company_type',
  'company_authority',
  'licence_number',
  'licence_expires_on',
  'company_address',
  'company_address_ar',
  'company_trn',
  'support_email',
  'support_phone',
  'support_hours',
] as const;

const siteKey = ['site-company'];
const adminKey = ['platform', 'company'];

/** The company as anyone sees it (a change shows here within 10 minutes). */
export function useSiteCompany() {
  return useQuery({
    queryKey: siteKey,
    queryFn: async (): Promise<SiteCompany> => {
      const { data, error } = await supabase.rpc('site_company');
      if (error) throw error;
      return data as unknown as SiteCompany;
    },
    staleTime: 10 * 60_000,
  });
}

export function useAdminCompany() {
  return useQuery({
    queryKey: adminKey,
    queryFn: async (): Promise<CompanyDetails> => {
      const { data, error } = await supabase.rpc('admin_company');
      if (error) throw error;
      return data as unknown as CompanyDetails;
    },
  });
}

/** Every field is sent; an empty box empties it. Changes gets what changed, and why when a reason is given. */
export function useSetCompany() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { details: Record<(typeof COMPANY_FIELDS)[number], string>; reason: string }) => {
      const { data, error } = await supabase.rpc('admin_set_company', { p: asJson(v.details), p_reason: v.reason.trim() || undefined });
      if (error) throw error;
      return data as unknown as CompanyDetails;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: siteKey });
      void client.invalidateQueries({ queryKey: adminKey });
      void client.invalidateQueries({ queryKey: ['platform', 'audit'] });
    },
  });
}
