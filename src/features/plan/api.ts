/** The salon's plan (docs/06; full update, Phase 6): its access and price, the owner's request, the pilot code. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays } from 'date-fns/addDays';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { format } from 'date-fns/format';
import { parseISO } from 'date-fns/parseISO';

import type { ListPrice } from '@/config/pricing';
import { isCurrency, type CurrencyCode } from '@/lib/currencies';
import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const planKey = (businessId: string) => ['plan', businessId] as const;

export type AccessType = 'trial' | 'pilot' | 'paid' | 'comp';

/**
 * A salon's group in the platform console (owner, 2026-11-08), one each, so the Overview's groups add up: closed,
 * free for good ('comp'), paid, pilot, another free period, or ended (its last period is over). The database decides it.
 */
export type SalonStatus = 'closed' | 'comp' | 'paid' | 'pilot' | 'free' | 'ended';

/** One branch's line of the bill: its people (the owner and the accountant count at the first branch) and price. */
export interface BranchLine {
  branch_id: string;
  name: string;
  people: number;
  extra_people: number;
  monthly_minor: number;
}

/**
 * The salon's plan (full update, Phase 6): its access — the free period, the pilot, paid, or free for good; billing
 * switched on or off for everyone — and its price per branch: the base covers `included_people` sign-ins at a branch,
 * each one after that adds the extra; totals for 1, 6 (10% off) and 12 months (the price of 10).
 */
export interface PlanStatus {
  /** New work can be saved (the server's one access check). */
  active: boolean;
  /** Off: nobody is asked to pay and no price or plan is shown in the app. */
  billing_enabled: boolean;
  access_type: AccessType;
  /** The last free day (free period or pilot). */
  free_until: string | null;
  /** In the free period or the pilot, or free for good. */
  free: boolean;
  pilot_code: string | null;
  paid_until: string | null;
  paid: boolean;
  /** A disputed card payment (Part 2.4): the paid time opens the salon only until this day. */
  grace_until?: string | null;
  /** In the public free period (not a pilot). */
  trial: boolean;
  /** The salon's business date. */
  today: string;
  /** Everyone who signs in: the owner and every staff login. */
  people: number;
  included_people: number;
  base_minor: number;
  extra_person_minor: number;
  /** Every branch together, for one month. */
  monthly_minor: number;
  /** The salon's own currency when the price list has it, otherwise USD (Part 2.1). */
  currency: CurrencyCode;
  branches: BranchLine[];
  /** Each billing length's price from the price list, every branch together. */
  lengths: { months: number; total_minor: number }[];
  /** The same in US dollars: the card price (Creem). */
  card_lengths: { months: number; total_minor: number }[];
  requested_at: string | null;
  requested_months: number | null;
  /** Starter, Advanced and Team are sold (22 Dec 2026); off until the Console switch. The rest is there from then on. */
  new_plans?: boolean;
  /** The plan today; null while every feature is open (free time, free for good, or before the new plans). */
  plan?: PlanKey | null;
  period_months?: number | null;
  next_plan?: PlanKey | null;
  next_from?: string | null;
  /** What the plan does not include (Starter), as the database locks it. */
  locked?: LockedFeature[];
  requested_plan?: PlanKey | null;
  requested_amount_minor?: number | null;
}

export type PlanKey = 'starter' | 'advanced' | 'team' | 'existing';

/** The features only Advanced and Team have (the database's advanced_features). */
export type LockedFeature =
  | 'payroll'
  | 'attendance'
  | 'leave'
  | 'stock'
  | 'packages'
  | 'memberships'
  | 'loyalty'
  | 'gift_cards'
  | 'licences'
  | 'full_reports'
  | 'accounting'
  | 'accountant'
  | 'home_service'
  | 'pet_report'
  // Release 7.
  | 'staff_prices'
  | 'waitlist'
  | 'free_time'
  | 'group_bookings';

export function usePlanStatus(businessId: string) {
  return useQuery({
    queryKey: planKey(businessId),
    queryFn: async (): Promise<PlanStatus> => {
      const { data, error } = await supabase.rpc('plan_status', { p_business: businessId });
      if (error) throw error;
      const r = data as unknown as PlanStatus;
      return {
        ...r,
        people: Number(r.people),
        included_people: Number(r.included_people),
        base_minor: Number(r.base_minor),
        extra_person_minor: Number(r.extra_person_minor),
        monthly_minor: Number(r.monthly_minor),
        currency: isCurrency(r.currency) ? r.currency : 'USD',
        branches: (r.branches ?? []).map((b) => ({
          ...b,
          people: Number(b.people),
          extra_people: Number(b.extra_people),
          monthly_minor: Number(b.monthly_minor),
        })),
        lengths: (r.lengths ?? []).map((l) => ({ months: Number(l.months), total_minor: Number(l.total_minor) })),
        card_lengths: (r.card_lengths ?? []).map((l) => ({ months: Number(l.months), total_minor: Number(l.total_minor) })),
      };
    },
  });
}

/** Free days left after today: 0 on the last free day (and after it). */
export function freeDaysLeft(p: Pick<PlanStatus, 'free_until' | 'today'>): number {
  return p.free_until ? Math.max(differenceInCalendarDays(parseISO(p.free_until), parseISO(p.today)), 0) : 0;
}

/** The last thing this salon had was a plan it paid for, not free time: its words are about the plan (1 Jan 2027). */
export function paidLast(p: Pick<PlanStatus, 'paid_until' | 'free_until'>): boolean {
  return !!p.paid_until && (!p.free_until || p.paid_until > p.free_until);
}

/** Days left of a paid plan after today (0 on its last day); null when it is not the paid plan that ends next. Time paid
 *  ahead is already in `paid_until`. */
export function paidDaysLeft(p: Pick<PlanStatus, 'paid' | 'paid_until' | 'free_until' | 'access_type' | 'today'>): number | null {
  if (!p.paid || !p.paid_until || p.access_type === 'comp' || !paidLast(p)) return null;
  return differenceInCalendarDays(parseISO(p.paid_until), parseISO(p.today));
}

/** Prices, plans and payment show only while billing is on and the salon is not free (brief: nothing about paying
 *  while billing is off or during the free period or the pilot). */
export function showsBilling(p: Pick<PlanStatus, 'billing_enabled' | 'free'>): boolean {
  return p.billing_enabled && !p.free;
}

/** Choosing and paying for a plan. Once Starter, Advanced and Team are sold it is open at any time in the free time too
 *  (owner, 23 Dec 2026): the paid time then starts the day after the free time ends. Not for a salon free for good. */
export function showsPlans(p: Pick<PlanStatus, 'billing_enabled' | 'free' | 'new_plans' | 'access_type'>): boolean {
  return showsBilling(p) || (p.billing_enabled && Boolean(p.new_plans) && p.access_type !== 'comp');
}

/** The day a plan paid for in the free time begins (the day after it), or null when none is waiting for that. */
export function startsAfterFree(p: Pick<PlanStatus, 'free' | 'free_until' | 'paid_until' | 'access_type'>): string | null {
  if (!p.free || p.access_type === 'comp' || !p.free_until || !p.paid_until || p.paid_until <= p.free_until) return null;
  return format(addDays(parseISO(p.free_until), 1), 'yyyy-MM-dd');
}

export type PilotRefusal =
  | 'invalid_code'
  | 'code_expired'
  | 'code_used_up'
  | 'pilot_already'
  | 'pilot_not_needed'
  | 'pilot_full'
  | 'too_many_attempts';

/** The owner enters a pilot code; the server checks it (any letter case) and answers ok or why not. */
export function useRedeemPilotCode(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const { data, error } = await supabase.rpc('redeem_pilot_code', { p_business: businessId, p_code: code });
      if (error) throw error;
      return data as unknown as { ok: boolean; reason?: PilotRefusal; free_until?: string };
    },
    onSuccess: (r) => {
      if (r.ok) void client.invalidateQueries({ queryKey: planKey(businessId) });
    },
  });
}

export function useRequestPlan(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { months: number; note: string; plan?: PlanKey }) => {
      const { error } = await supabase.rpc('request_plan', {
        p_business: businessId,
        p_months: v.months,
        p_note: v.note,
        ...(v.plan ? { p_plan: v.plan } : {}),
      });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: planKey(businessId) }),
  });
}

export function useIsPlatformAdmin() {
  return useQuery({
    queryKey: ['platform', 'admin'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('is_platform_admin');
      if (error) throw error;
      return data === true;
    },
    staleTime: 5 * 60_000,
  });
}

export interface AdminSalon {
  business_id: string;
  name: string;
  code: string;
  created_at: string;
  owner_name: string | null;
  owner_email: string | null;
  branches: number;
  paid_until: string | null;
  active: boolean;
  requested_at: string | null;
  requested_months: number | null;
  request_note: string | null;
  country_code: string;
  timezone: string;
  people: number;
  monthly_minor: number;
  plan_currency: CurrencyCode;
  /** In the public free period (when active). */
  trial: boolean;
  access_type: AccessType | null;
  free_until: string | null;
  pilot_code: string | null;
  admin_note: string | null;
  /** Active staff logins (not the owner). */
  staff: number;
  last_active: string | null;
  status: SalonStatus;
  /** For an ended salon: the day its last free, paid or pilot period ended. */
  ended_on: string | null;
  /** When the owner deleted their account (owner's brief A1): owner_name and owner_email are null then. */
  owner_deleted_at: string | null;
  /** A closed salon: when, the reason typed, and the platform owner who closed it (none when the owner deleted their
   *  account). */
  closed_at: string | null;
  close_note: string | null;
  closed_by_name: string | null;
  /** The currency the salon sells in (its own money), beside plan_currency, the one its plan is billed in (C2). */
  local_currency: string;
  /** Plan payments counted (test payments and test salons left out), per currency (C1's revenue sort). */
  revenue: { currency: string; minor: number }[];
  /** How to reach the owner (C3): email; WhatsApp only if they agreed, and since when; the app's language they use. */
  email: string | null;
  whatsapp: string | null;
  whatsapp_ok_at: string | null;
  language: string;
  /** The last "Message owner" opened from the console. */
  contacted_at: string | null;
  /** A waiting plan request (C4): when it was first asked and how many times since the last payment or ending. */
  request_first_at: string | null;
  request_times: number;
  /** For the export (brief of 28 Nov, 2.1): the owner's phone number (with or without the WhatsApp OK), when the owner
   *  last signed in (none once deleted), and the salon's type: "gents", "ladies", or "gents, ladies" when branches differ. */
  phone: string | null;
  owner_last_sign_in_at: string | null;
  mode: string | null;
  /** Its card payment is disputed: its paid time counts only until this day. */
  grace_until: string | null;
}

export function useAdminSalons() {
  return useQuery({
    queryKey: ['platform', 'salons'],
    queryFn: async (): Promise<AdminSalon[]> => {
      // In the list's own order (requests first, then the newest), in one answer: a list of rows stops at 1,000, and
      // asking page by page works the whole list out again for each (migration 122).
      const { data, error } = await supabase.rpc('admin_salon_list');
      if (error) throw error;
      // admin_salons' columns and admin_salon_extras' (migration 125).
      const rows = data as unknown as (Database['public']['Functions']['admin_salons']['Returns'][number] &
        Omit<Database['public']['Functions']['admin_salon_extras']['Returns'][number], 'business_id' | 'revenue'> & {
          revenue: { currency: string; minor: number }[] | null;
        })[];
      return rows.map((s) => ({
        ...s,
        local_currency: s.local_currency ?? s.plan_currency,
        revenue: (s.revenue ?? []).map((r) => ({ currency: r.currency, minor: Number(r.minor) })),
        language: s.language ?? 'en',
        request_times: s.request_times ?? 0,
        monthly_minor: Number(s.monthly_minor),
        plan_currency: isCurrency(s.plan_currency) ? s.plan_currency : 'USD',
        access_type: (s.access_type as AccessType | null) ?? null,
        status: s.status as SalonStatus,
      }));
    },
  });
}

export function useAdminPlanAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (
      v:
        | { business: string; action: 'activate'; months: number; amount_minor: number; note: string; method?: 'bank' | 'other'; plan?: PlanKey }
        | { business: string; action: 'end'; note: string },
    ) => {
      const { error } =
        v.action === 'activate'
          ? await supabase.rpc('admin_activate', {
              p_business: v.business,
              p_months: v.months,
              p_amount_minor: v.amount_minor,
              p_note: v.note,
              ...(v.method ? { p_method: v.method } : {}),
              ...(v.plan ? { p_plan: v.plan } : {}),
            })
          : await supabase.rpc('admin_end_plan', { p_business: v.business, p_note: v.note });
      if (error) throw error;
    },
    onSettled: () =>
      Promise.all([client.invalidateQueries({ queryKey: ['platform'] }), client.invalidateQueries({ queryKey: ['plan', 'invoices'] })]),
  });
}

/** Where salons pay (set by the platform owner): bank transfer details and/or a card payment link. */
export interface PaymentDetails {
  bank_name: string | null;
  bank_account_name: string | null;
  bank_iban: string | null;
  bank_swift: string | null;
  pay_link_url: string | null;
  pay_note: string | null;
}

/** One country's prices, the logins a branch includes and a new salon's free days: public_prices(). */
export interface PublicPrices {
  included_people: number;
  public_free_days: number;
  prices: ListPrice[];
  /** Starter, Advanced and Team are on sale (22 Dec 2026). */
  newPlans: boolean;
  /** Their prices; null until they are on sale, and when the country chosen at sign-up has its price shown later. */
  plans: PublicPlanList | null;
}

type PlanMonths = Record<3 | 6 | 12, { branch_minor: number; person_minor: number }>;
export type PublicPlanList = Record<'starter' | 'advanced' | 'team', PlanMonths>;

interface PlanRow {
  plan: string;
  months: number;
  branch_minor: number;
  person_minor: number;
}

/** public_prices()'s plan rows by plan and length; null while the plans are off or a price is missing. */
export function publicPlans(r: { new_plans?: boolean; plans?: PlanRow[] | null }): PublicPlanList | null {
  const rows = r.plans;
  if (!r.new_plans || !rows) return null;
  const out: Record<string, Record<number, { branch_minor: number; person_minor: number }>> = {};
  for (const plan of ['starter', 'advanced', 'team']) {
    out[plan] = {};
    for (const months of [3, 6, 12]) {
      const p = rows.find((x) => x.plan === plan && Number(x.months) === months);
      if (!p) return null;
      out[plan]![months] = { branch_minor: Number(p.branch_minor), person_minor: Number(p.person_minor) };
    }
  }
  return out as unknown as PublicPlanList;
}

/**
 * What anyone may read about prices (Contact, the FAQ, sign-up). The server takes the country from the connection and
 * answers with that country's price (owner, 1 Jan 2027). `chosen`: the country picked at sign-up; its price comes back
 * when it is the standard one or the connection is from there, otherwise none.
 */
export function usePublicPrices(chosen?: string) {
  return useQuery({
    queryKey: ['platform', 'prices', chosen ?? 'own'],
    queryFn: async (): Promise<PublicPrices> => {
      const { data, error } = await supabase.rpc('public_prices', chosen ? { p_country: chosen } : {});
      if (error) throw error;
      const r = data as unknown as Omit<PublicPrices, 'plans' | 'newPlans'> & Parameters<typeof publicPlans>[0];
      return {
        newPlans: Boolean(r.new_plans),
        plans: publicPlans(r),
        included_people: Number(r.included_people),
        public_free_days: Number(r.public_free_days),
        prices: (r.prices ?? []).map((p) => ({
          currency: p.currency,
          months: Number(p.months),
          branch_minor: Number(p.branch_minor),
          login_minor: Number(p.login_minor),
        })),
      };
    },
    staleTime: 60 * 60 * 1000,
  });
}

export function usePaymentDetails() {
  return useQuery({
    queryKey: ['platform', 'payment-details'],
    queryFn: async (): Promise<PaymentDetails> => {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('bank_name, bank_account_name, bank_iban, bank_swift, pay_link_url, pay_note')
        .single();
      if (error) throw error;
      return data as PaymentDetails;
    },
  });
}

export function useSetPaymentDetails() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: Record<keyof PaymentDetails, string>) => {
      const { error } = await supabase.rpc('admin_set_payment_details', { p: v });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['platform', 'payment-details'] }),
  });
}
