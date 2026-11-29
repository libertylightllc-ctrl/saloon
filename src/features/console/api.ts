/**
 * The platform console (owner, 2026-10-06): the whole service for platform owners — totals, salons, accounts, plan
 * requests and payments, history — read through functions that check the caller is a platform owner.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ContactSetting } from '@/features/landing/contact';
import { useIsPlatformAdmin } from '@/features/plan/api';
import { allPages } from '@/lib/allPages';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import type { OtherSalon } from './duplicates';

export interface Overview {
  salons: number;
  salons_closed: number;
  salons_plan_active: number;
  /** In the public free period (not counted in salons_plan_active). */
  salons_trial: number;
  salons_pilot: number;
  salons_comp: number;
  /** Open salons whose last period is over (owner, 2026-11-08): with the four above, they add up to `salons`. */
  salons_ended: number;
  /** Test salons, left out of every other number here (final brief E1). */
  salons_test: number;
  billing_enabled: boolean;
  pilot_places_left: number;
  pilot_applications_new: number;
  plan_requests_open: number;
  /** Open salons only, from here (owner's brief A3): test and closed salons are left out. */
  branches: number;
  /** Every account once, test salons' left out (owner's brief A3): active + switched off + deleted. */
  accounts: number;
  accounts_active: number;
  accounts_off: number;
  accounts_deleted: number;
  /** Test salons' accounts: in the Accounts list, not in these numbers. */
  accounts_test: number;
  owners: number;
  staff_logins: number;
  no_salon: number;
  /** New salons (not accounts), closed ones included: they did sign up. */
  new_salons_7d: number;
  new_salons_30d: number;
  /** Open salons where someone signed in this week, and the accounts that did. */
  salons_signed_in_7d: number;
  signed_in_7d: number;
  countries: { code: string; salons: number }[];
  sales_month: { currency: string; count: number; total_minor: number }[];
  /** Plan payments all time and this month (owner's brief A4): test salons' and payments marked Test or Void left out. */
  plan_income: { currency: string; total_minor: number }[];
  plan_income_month: { currency: string; total_minor: number }[];
}

/** A recorded plan payment (Console → Overview → the payments behind the totals, owner's brief A4). */
export interface PlanPayment {
  id: string;
  business_id: string;
  salon: string;
  code: string;
  closed: boolean;
  test_salon: boolean;
  months: number | null;
  amount_minor: number;
  currency: string | null;
  paid_until: string | null;
  note: string | null;
  by_name: string | null;
  created_at: string;
  mark: 'test' | 'void' | null;
  mark_reason: string | null;
  marked_at: string | null;
  marked_by_name: string | null;
  /** In the totals: not on a test salon, not marked Test or Void. */
  counted: boolean;
  /** Refunded so far (Part 2.4); the totals count the payment less this. */
  refunded_minor: number;
  method: string | null;
}

export function usePayments(enabled: boolean) {
  return useQuery({
    queryKey: ['platform', 'payments'],
    enabled,
    queryFn: async (): Promise<PlanPayment[]> => {
      const data = await allPages((from, to) => supabase.rpc('admin_payments').range(from, to));
      return data.map((p) => ({
        ...p,
        amount_minor: Number(p.amount_minor ?? 0),
        refunded_minor: Number(p.refunded_minor ?? 0),
        mark: p.mark === 'test' || p.mark === 'void' ? p.mark : null,
      }));
    },
  });
}

/** A refund of a plan payment, all that is left or part of it, with a reason (Part 2.4); the payment never changes. */
export function useRecordRefund() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, amount, reason }: { id: string; amount: number; reason: string }) => {
      const { error } = await supabase.rpc('admin_record_refund', { p_event: id, p_amount_minor: amount, p_reason: reason.trim() });
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([client.invalidateQueries({ queryKey: ['platform'] }), client.invalidateQueries({ queryKey: ['plan', 'invoices'] })]),
  });
}

/** Mark a payment Test or Void, or count it again (mark null); a reason is needed. Logged in Changes. */
export function useMarkPayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, mark, reason }: { id: string; mark: 'test' | 'void' | null; reason: string }) => {
      const { error } = await supabase.rpc('admin_mark_payment', { p_event: id, p_mark: mark as string, p_reason: reason.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export function useOverview() {
  return useQuery({
    queryKey: ['platform', 'overview'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_overview');
      if (error) throw error;
      return data as unknown as Overview;
    },
  });
}

export function useSalonStats() {
  return useQuery({
    queryKey: ['platform', 'salon-stats'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_salon_stats_list'); // in one answer, as the salon list
      if (error) throw error;
      const rows = data as unknown as Database['public']['Functions']['admin_salon_stats']['Returns'];
      return new Map(rows.map((s) => [s.business_id, { ...s, sales_month_minor: Number(s.sales_month_minor) }]));
    },
  });
}

/** Salons that look like the same owner (owner's fix list C4): same owner name or number, with the other salons and
 *  their codes. Deleted accounts are left out (owner's brief A2). */
export function useSalonDuplicates() {
  return useQuery({
    queryKey: ['platform', 'salon-duplicates'],
    queryFn: async () => {
      const data = await allPages((from, to) =>
        supabase.rpc('admin_salon_duplicates').order('business_id').order('reason').range(from, to),
      );
      const bySalon = new Map<string, { name?: OtherSalon[]; phone?: OtherSalon[] }>();
      for (const d of data) bySalon.set(d.business_id, { ...bySalon.get(d.business_id), [d.reason]: d.others as unknown as OtherSalon[] });
      return bySalon;
    },
  });
}

export type Account = {
  user_id: string;
  email: string | null;
  username: string | null;
  display_name: string | null;
  role: string | null;
  business_id: string | null;
  salon: string | null;
  active: boolean | null;
  created_at: string;
  last_sign_in_at: string | null;
  confirmed: boolean;
  provider: string;
  platform_owner: boolean;
  /** The owner's mobile / WhatsApp number from sign-up or setup, and whether (and when) they said OK to WhatsApp. */
  phone: string | null;
  whatsapp_ok: boolean;
  whatsapp_ok_at: string | null;
  /** When the person deleted their account (owner's brief A1); their email and number are not returned then. */
  deleted_at: string | null;
};

export function useAccounts() {
  return useQuery({
    queryKey: ['platform', 'accounts'],
    queryFn: async (): Promise<Account[]> => {
      // Newest first, as the function orders them, past the API's 1,000 rows.
      return (await allPages((from, to) => supabase.rpc('admin_accounts').range(from, to))) as Account[];
    },
  });
}

export function usePlanEvents() {
  return useQuery({
    queryKey: ['platform', 'plan-events'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_plan_events', { p_limit: 300 });
      if (error) throw error;
      return (data ?? []).map((e) => ({ ...e, amount_minor: e.amount_minor === null ? null : Number(e.amount_minor) }));
    },
  });
}

/** What the console's Activity lists (still-open brief of 29 Nov 2026, Part 3.1): platform events only; a salon's own
 *  history (payroll, cash, attendance, sales…) stays in that salon. The server sends nothing else. */
export const ACTIVITY_KINDS = ['signup', 'sign_in', 'salon', 'plan', 'payment', 'support', 'error'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** The platform's events across salons, or of one salon; of one kind, or all. */
export function useActivity(businessId: string | null, kind: ActivityKind | null = null) {
  return useQuery({
    queryKey: ['platform', 'activity', businessId, kind],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_activity', {
        p_business: businessId ?? undefined,
        p_limit: 300,
        p_kind: kind ?? undefined,
      });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Name or remove a platform owner by the email they sign in with. */
export function useSetPlatformOwner() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ email, on }: { email: string; on: boolean }) => {
      const { error } = await supabase.rpc('admin_set_platform_owner', { p_email: email.trim(), p_on: on });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** Close a salon: every login switched off, the plan ended; nothing deleted. A reason is needed. */
export function useCloseSalon() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ business, note }: { business: string; note: string }) => {
      const { error } = await supabase.rpc('admin_close_salon', { p_business: business, p_note: note.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** Billing for everyone and the free days (full update, Phase 6 g). */
export interface BillingSettings {
  billing_enabled: boolean;
  public_free_days: number;
  pilot_free_days: number;
  pilot_max_salons: number;
}

export function useBillingSettings() {
  return useQuery({
    queryKey: ['platform', 'billing'],
    queryFn: async (): Promise<BillingSettings> => {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('billing_enabled, public_free_days, pilot_free_days, pilot_max_salons')
        .single();
      if (error) throw error;
      return data as unknown as BillingSettings;
    },
  });
}

export function useSetBilling() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (p: Partial<BillingSettings>) => {
      const { error } = await supabase.rpc('admin_set_billing', { p });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** The WhatsApp number and message (owner's fix list A4): typed as people write them; the database keeps +E.164. */
export function useSetContact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ number, message }: { number: string; message: string }) => {
      const { data, error } = await supabase.rpc('admin_set_contact', { p_number: number, p_message: message });
      if (error) throw error;
      return data as unknown as ContactSetting;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['site-contact'] });
      void client.invalidateQueries({ queryKey: ['platform'] });
    },
  });
}

export type AccessAction = 'pilot' | 'extend' | 'set_end' | 'end_now' | 'comp' | 'note';

/** The salons marked as test salons (final brief E1): labelled "Test" in the lists, left out of the Overview. */
export function useTestSalons() {
  return useQuery({
    queryKey: ['platform', 'test-salons'],
    queryFn: async () => {
      const data = await allPages((from, to) => supabase.rpc('admin_test_salons').order('business_id').range(from, to));
      return new Set(data.map((r) => r.business_id));
    },
  });
}

/** Mark or unmark a test salon; the Overview, the lists and Changes follow. */
export function useSetTestSalon() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { businessId: string; test: boolean }) => {
      const { error } = await supabase.rpc('admin_set_test_salon', { p_business: v.businessId, p_test: v.test });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/** One salon's access: make pilot (days or a date), extend 30 days, set the end, end now, free for good, the note. */
export function useSetAccess() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { businessId: string; action: AccessAction; days?: number; until?: string; note?: string }) => {
      const { error } = await supabase.rpc('admin_set_access', {
        p_business: v.businessId,
        p: { action: v.action, days: v.days, until: v.until, note: v.note },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['platform'] });
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
  });
}

export interface PilotCode {
  code: string;
  days: number;
  max_uses: number;
  uses: number;
  expires_on: string | null;
  note: string | null;
  disabled: boolean;
  created_at: string;
  created_by: string | null;
}

export function usePilotCodes() {
  return useQuery({
    queryKey: ['platform', 'pilot-codes'],
    queryFn: async (): Promise<PilotCode[]> => {
      const { data, error } = await supabase.rpc('admin_pilot_codes');
      if (error) throw error;
      return (data ?? []) as unknown as PilotCode[];
    },
  });
}

export function useCreatePilotCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (p: { code?: string; days?: number; max_uses?: number; expires_on?: string; note?: string }) => {
      const { data, error } = await supabase.rpc('admin_create_pilot_code', { p });
      if (error) throw error;
      return data as unknown as string;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export function useDisablePilotCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const { error } = await supabase.rpc('admin_disable_pilot_code', { p_code: code });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export interface PilotApplication {
  id: string;
  name: string;
  salon_name: string;
  emirate: string;
  area: string | null;
  salon_type: string;
  staff_count: number;
  whatsapp: string;
  language: string;
  whatsapp_ok: boolean;
  status: 'new' | 'approved' | 'declined';
  code: string | null;
  created_at: string;
  decided_at: string | null;
}

const pilotApplications = {
  queryKey: ['platform', 'pilot-applications'],
  queryFn: async (): Promise<PilotApplication[]> => {
    const { data, error } = await supabase.rpc('admin_pilot_applications');
    if (error) throw error;
    return (data ?? []) as unknown as PilotApplication[];
  },
};

export function usePilotApplications() {
  return useQuery(pilotApplications);
}

/**
 * How many applications are still New, for the badges (owner's fix list A1: the Pilot tab, More, the sidebar, the
 * bell, the browser tab): platform owners only, looked at again every 2 minutes; 0 for everyone else. Approving or
 * declining one refreshes it at once (the decision refreshes every platform query).
 */
export function useNewPilotApplications(): number {
  const admin = useIsPlatformAdmin();
  const apps = useQuery({ ...pilotApplications, enabled: admin.data === true, refetchInterval: 2 * 60_000 });
  return admin.data === true ? (apps.data ?? []).filter((a) => a.status === 'new').length : 0;
}

/** Approve (a one-use code for the pilot's days, for a WhatsApp message) or decline. */
export function useDecidePilotApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; approve: boolean }) => {
      const { data, error } = await supabase.rpc('admin_decide_pilot_application', { p_id: v.id, p_approve: v.approve });
      if (error) throw error;
      return data as unknown as { code: string | null; name: string; whatsapp: string; language: string; days: number };
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

export interface AuditRow {
  id: string;
  actor: string | null;
  action: string;
  salon: string | null;
  subject: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

/** Who changed what and when, with the old and new values. */
export function usePlatformAudit() {
  return useQuery({
    queryKey: ['platform', 'audit'],
    queryFn: async (): Promise<AuditRow[]> => {
      const { data, error } = await supabase.rpc('admin_platform_audit', { p_limit: 300 });
      if (error) throw error;
      return (data ?? []) as unknown as AuditRow[];
    },
  });
}
