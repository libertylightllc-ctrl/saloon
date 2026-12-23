/**
 * Packages, memberships and loyalty (Release 3): the owner's set-up lists. Every change goes through one database
 * function that also writes the activity log. Edits apply to new sales only; a package or membership that was ever
 * sold is never deleted, it stops selling (Stopped Selling, status 'deleted') while customers' balances keep working,
 * and can be sold again (Release 3.1).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { activeCurrency, decimalsOf } from '@/lib/money';
import { asJson, supabase } from '@/lib/supabase';

export type MembershipBenefit = 'visits' | 'unlimited' | 'percent_off';
export type StampReward = 'free_service' | 'percent_off';
export type RewardCommission = 'none' | 'normal';
/** On sale, or Stopped Selling (kept because it was sold). */
export type PrepaidStatus = 'active' | 'deleted';

/** Where something is sold and used: every branch (later ones too), or the branches picked. */
export interface Branches {
  all_branches: boolean;
  branch_ids: string[];
}

export interface PackageItem {
  service_id: string;
  sessions: number;
  /** The pet sizes they are for (Release 6); none: every size. */
  sizes?: string[] | null;
}

export interface Package extends Branches {
  id: string;
  name: string;
  price_minor: number;
  /** Null: no end date. */
  valid_months: number | null;
  shareable: boolean;
  /** Up to 200 letters, kept with each one sold; on the card and the receipt. */
  terms?: string | null;
  /** Can be used on a home visit (Release 4). Each one sold keeps the rule it was sold with. */
  at_home?: boolean;
  items: PackageItem[];
  status?: PrepaidStatus;
}

export interface Membership extends Branches {
  id: string;
  name: string;
  monthly_price_minor: number;
  benefit: MembershipBenefit;
  visits_per_month: number | null;
  /** Unlimited: what commission is paid on, each visit. */
  value_per_visit_minor: number | null;
  percent_bps: number | null;
  /** % off: every service. */
  all_services: boolean;
  service_ids: string[];
  grace_days: number;
  carry_over: boolean;
  status?: PrepaidStatus;
  /** Release 3.1 rules (H 31), all optional: none when null. Visits a day is for Unlimited only. */
  terms?: string | null;
  /** Can be used on a home visit (Release 4). */
  at_home?: boolean;
  daily_limit?: number | null;
  joining_fee_minor?: number | null;
  min_months?: number | null;
  max_pause_days?: number | null;
}

export interface LoyaltySettings extends Branches {
  stamps_on: boolean;
  stamps_needed: number;
  stamp_reward: StampReward;
  stamp_reward_bps: number | null;
  stamp_expiry_months: number;
  stamp_service_ids: string[];
  points_on: boolean;
  /** Points earned for every `points_earn_minor` paid ("Earn 200 points for every QAR 200"), whole numbers. */
  points_earn: number;
  points_earn_minor: number;
  points_reward_points: number;
  points_reward_minor: number;
  points_min: number;
  points_expiry_months: number;
  free_reward_commission: RewardCommission;
}

export type PackageInput = Omit<Package, 'id' | 'status'> & { id?: string };
export type MembershipInput = Omit<Membership, 'id' | 'status'> & { id?: string };

/** What a salon starts with: loyalty off, the brief's defaults ready for when the owner turns it on. */
export const LOYALTY_DEFAULTS: LoyaltySettings = {
  stamps_on: false,
  stamps_needed: 10,
  stamp_reward: 'free_service',
  stamp_reward_bps: null,
  stamp_expiry_months: 12,
  stamp_service_ids: [],
  points_on: false,
  points_earn: 1,
  points_earn_minor: 100,
  points_reward_points: 100,
  points_reward_minor: 1000,
  points_min: 100,
  points_expiry_months: 12,
  free_reward_commission: 'none',
  all_branches: true,
  branch_ids: [],
};

const prepaidKey = keys.prepaid;

async function fetchPackages(businessId: string, statuses: PrepaidStatus[]): Promise<Package[]> {
  const { data, error } = await supabase
    .from('packages')
    .select(
      'id, name, price_minor, valid_months, shareable, terms, all_branches, status, package_items(service_id, sessions, sizes), package_branches(branch_id)',
    )
    .eq('business_id', businessId)
    .in('status', statuses)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(({ package_items, package_branches, ...k }) => ({
    ...k,
    status: k.status as PrepaidStatus,
    price_minor: Number(k.price_minor),
    items: package_items,
    branch_ids: package_branches.map((b) => b.branch_id),
  }));
}

/** The packages on sale (newest first), with their services and branches. */
export function usePackages(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'packages'],
    queryFn: () => fetchPackages(businessId, ['active']),
  });
}

/** Settings → Packages: those on sale and those that stopped selling (Release 3.1). */
export function usePackageList(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'packages', 'all'],
    queryFn: () => fetchPackages(businessId, ['active', 'deleted']),
  });
}

const nullableNumber = (v: number | string | null) => (v === null ? null : Number(v));

async function fetchMemberships(
  businessId: string,
  statuses: PrepaidStatus[],
): Promise<Membership[]> {
  const { data, error } = await supabase
    .from('memberships')
    .select(
      'id, name, monthly_price_minor, benefit, visits_per_month, value_per_visit_minor, percent_bps, all_services, grace_days, carry_over, all_branches, status, terms, daily_limit, joining_fee_minor, min_months, max_pause_days, membership_services(service_id), membership_branches(branch_id)',
    )
    .eq('business_id', businessId)
    .in('status', statuses)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(({ membership_services, membership_branches, ...m }) => ({
    ...m,
    status: m.status as PrepaidStatus,
    benefit: m.benefit as MembershipBenefit,
    monthly_price_minor: Number(m.monthly_price_minor),
    value_per_visit_minor: nullableNumber(m.value_per_visit_minor),
    joining_fee_minor: nullableNumber(m.joining_fee_minor),
    service_ids: membership_services.map((s) => s.service_id),
    branch_ids: membership_branches.map((b) => b.branch_id),
  }));
}

/** The memberships on sale (newest first), with the services they cover, their branches and rules. */
export function useMemberships(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'memberships'],
    queryFn: () => fetchMemberships(businessId, ['active']),
  });
}

/** Settings → Memberships: those on sale and those that stopped selling (Release 3.1). */
export function useMembershipList(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'memberships', 'all'],
    queryFn: () => fetchMemberships(businessId, ['active', 'deleted']),
  });
}

export interface PrepaidCount {
  /** Customers holding it now: a package still running with sessions left; a membership not cancelled. */
  active: number;
  sold: number;
}

export interface PrepaidCounts {
  packages: Record<string, PrepaidCount>;
  memberships: Record<string, PrepaidCount>;
}

const countsOf = (raw: unknown): Record<string, PrepaidCount> => {
  const out: Record<string, PrepaidCount> = {};
  if (raw && typeof raw === 'object')
    for (const [id, c] of Object.entries(
      raw as Record<string, { active?: unknown; sold?: unknown }>,
    ))
      out[id] = { active: Number(c?.active ?? 0), sold: Number(c?.sold ?? 0) };
  return out;
};

/** Each package's and membership's active and sold counts (prepaid_counts, owner only). */
export function usePrepaidCounts(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'counts'],
    retry: false,
    queryFn: async (): Promise<PrepaidCounts> => {
      const { data, error } = await supabase.rpc('prepaid_counts', { p_business: businessId });
      if (error) throw error;
      const raw = (data ?? {}) as { packages?: unknown; memberships?: unknown };
      return { packages: countsOf(raw.packages), memberships: countsOf(raw.memberships) };
    },
  });
}

/** Sell Again: a package or membership from Stopped Selling goes back on sale. */
export function useSellAgain(businessId: string, kind: 'package' | 'membership') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } =
        kind === 'package'
          ? await supabase.rpc('sell_again_package', { p_id: id })
          : await supabase.rpc('sell_again_membership', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: prepaidKey(businessId) }),
  });
}

/** The salon's loyalty settings; the defaults (off) until the owner saves them. */
export function useLoyaltySettings(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'loyalty'],
    queryFn: async (): Promise<LoyaltySettings> => {
      const [settings, services, branches] = await Promise.all([
        supabase.from('loyalty_settings').select('*').eq('business_id', businessId).maybeSingle(),
        supabase.from('loyalty_services').select('service_id').eq('business_id', businessId),
        supabase.from('loyalty_branches').select('branch_id').eq('business_id', businessId),
      ]);
      for (const r of [settings, services, branches]) if (r.error) throw r.error;
      // "1 point for every 1 of the currency" until the owner saves a rule.
      const oneUnit = 10 ** decimalsOf(activeCurrency());
      if (!settings.data) return { ...LOYALTY_DEFAULTS, points_earn_minor: oneUnit };
      const s = settings.data;
      return {
        stamps_on: s.stamps_on,
        stamps_needed: s.stamps_needed,
        stamp_reward: s.stamp_reward as StampReward,
        stamp_reward_bps: s.stamp_reward_bps,
        stamp_expiry_months: s.stamp_expiry_months,
        stamp_service_ids: (services.data ?? []).map((r) => r.service_id),
        points_on: s.points_on,
        points_earn: s.points_earn ?? 1,
        points_earn_minor: s.points_earn_minor === null ? oneUnit : Number(s.points_earn_minor),
        points_reward_points: s.points_reward_points,
        points_reward_minor: Number(s.points_reward_minor),
        points_min: s.points_min,
        points_expiry_months: s.points_expiry_months,
        free_reward_commission: s.free_reward_commission as RewardCommission,
        all_branches: s.all_branches,
        branch_ids: (branches.data ?? []).map((r) => r.branch_id),
      };
    },
  });
}

function useSave<I>(businessId: string, fn: 'save_package' | 'save_membership' | 'save_loyalty') {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: I) => {
      const { data, error } = await supabase.rpc(fn, {
        p: asJson({ ...input, business_id: businessId }),
      });
      if (error) throw error;
      return data as string | null;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: prepaidKey(businessId) }),
  });
}

export const useSavePackage = (businessId: string) =>
  useSave<PackageInput>(businessId, 'save_package');
export const useSaveMembership = (businessId: string) =>
  useSave<MembershipInput>(businessId, 'save_membership');
export const useSaveLoyalty = (businessId: string) =>
  useSave<LoyaltySettings>(businessId, 'save_loyalty');

function useDelete(businessId: string, fn: 'delete_package' | 'delete_membership') {
  const client = useQueryClient();
  return useMutation({
    /** True: it was never sold and is gone; false: it stopped selling and is hidden. */
    mutationFn: async (id: string): Promise<boolean> => {
      const { data, error } = await supabase.rpc(fn, { p_id: id });
      if (error) throw error;
      return (data as { removed?: boolean } | null)?.removed === true;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: prepaidKey(businessId) }),
  });
}

export const useDeletePackage = (businessId: string) => useDelete(businessId, 'delete_package');
export const useDeleteMembership = (businessId: string) =>
  useDelete(businessId, 'delete_membership');
