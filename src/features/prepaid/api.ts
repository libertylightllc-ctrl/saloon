/**
 * Packages, memberships and loyalty (Release 3): the owner's set-up lists. Every change goes through one database
 * function that also writes the activity log. Edits apply to new sales only; a package or membership that was ever
 * sold is never deleted, it stops selling and is hidden while customers' balances keep working.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { asJson, supabase } from '@/lib/supabase';

export type MembershipBenefit = 'visits' | 'unlimited' | 'percent_off';
export type StampReward = 'free_service' | 'percent_off';
export type RewardCommission = 'none' | 'normal';

/** Where something is sold and used: every branch (later ones too), or the branches picked. */
export interface Branches {
  all_branches: boolean;
  branch_ids: string[];
}

export interface PackageItem {
  service_id: string;
  sessions: number;
}

export interface Package extends Branches {
  id: string;
  name: string;
  price_minor: number;
  /** Null: no end date. */
  valid_months: number | null;
  shareable: boolean;
  items: PackageItem[];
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
}

export interface LoyaltySettings extends Branches {
  stamps_on: boolean;
  stamps_needed: number;
  stamp_reward: StampReward;
  stamp_reward_bps: number | null;
  stamp_expiry_months: number;
  stamp_service_ids: string[];
  points_on: boolean;
  /** Points for each 1 of the salon's currency paid. */
  points_per_unit: number;
  points_reward_points: number;
  points_reward_minor: number;
  points_min: number;
  points_expiry_months: number;
  free_reward_commission: RewardCommission;
}

export type PackageInput = Omit<Package, 'id'> & { id?: string };
export type MembershipInput = Omit<Membership, 'id'> & { id?: string };

/** What a salon starts with: loyalty off, the brief's defaults ready for when the owner turns it on. */
export const LOYALTY_DEFAULTS: LoyaltySettings = {
  stamps_on: false,
  stamps_needed: 10,
  stamp_reward: 'free_service',
  stamp_reward_bps: null,
  stamp_expiry_months: 12,
  stamp_service_ids: [],
  points_on: false,
  points_per_unit: 1,
  points_reward_points: 100,
  points_reward_minor: 1000,
  points_min: 100,
  points_expiry_months: 12,
  free_reward_commission: 'none',
  all_branches: true,
  branch_ids: [],
};

const prepaidKey = keys.prepaid;

/** The packages on sale (newest first), with their services and branches. */
export function usePackages(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'packages'],
    queryFn: async (): Promise<Package[]> => {
      const { data, error } = await supabase
        .from('packages')
        .select('id, name, price_minor, valid_months, shareable, all_branches, package_items(service_id, sessions), package_branches(branch_id)')
        .eq('business_id', businessId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(({ package_items, package_branches, ...k }) => ({
        ...k,
        price_minor: Number(k.price_minor),
        items: package_items,
        branch_ids: package_branches.map((b) => b.branch_id),
      }));
    },
  });
}

/** The memberships on sale (newest first), with the services they cover and their branches. */
export function useMemberships(businessId: string) {
  return useQuery({
    queryKey: [...prepaidKey(businessId), 'memberships'],
    queryFn: async (): Promise<Membership[]> => {
      const { data, error } = await supabase
        .from('memberships')
        .select(
          'id, name, monthly_price_minor, benefit, visits_per_month, value_per_visit_minor, percent_bps, all_services, grace_days, carry_over, all_branches, membership_services(service_id), membership_branches(branch_id)',
        )
        .eq('business_id', businessId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map(({ membership_services, membership_branches, ...m }) => ({
        ...m,
        benefit: m.benefit as MembershipBenefit,
        monthly_price_minor: Number(m.monthly_price_minor),
        value_per_visit_minor: m.value_per_visit_minor === null ? null : Number(m.value_per_visit_minor),
        service_ids: membership_services.map((s) => s.service_id),
        branch_ids: membership_branches.map((b) => b.branch_id),
      }));
    },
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
      if (!settings.data) return LOYALTY_DEFAULTS;
      const s = settings.data;
      return {
        stamps_on: s.stamps_on,
        stamps_needed: s.stamps_needed,
        stamp_reward: s.stamp_reward as StampReward,
        stamp_reward_bps: s.stamp_reward_bps,
        stamp_expiry_months: s.stamp_expiry_months,
        stamp_service_ids: (services.data ?? []).map((r) => r.service_id),
        points_on: s.points_on,
        points_per_unit: Number(s.points_per_unit),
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
      const { data, error } = await supabase.rpc(fn, { p: asJson({ ...input, business_id: businessId }) });
      if (error) throw error;
      return data as string | null;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: prepaidKey(businessId) }),
  });
}

export const useSavePackage = (businessId: string) => useSave<PackageInput>(businessId, 'save_package');
export const useSaveMembership = (businessId: string) => useSave<MembershipInput>(businessId, 'save_membership');
export const useSaveLoyalty = (businessId: string) => useSave<LoyaltySettings>(businessId, 'save_loyalty');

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
export const useDeleteMembership = (businessId: string) => useDelete(businessId, 'delete_membership');

/** Whether customers ever bought it, for the delete box's sentence (deleted completely, or stops selling). */
export function useEverSold(kind: 'package' | 'membership', id: string | null) {
  return useQuery({
    enabled: Boolean(id),
    queryKey: ['prepaid-sold', kind, id],
    queryFn: async (): Promise<boolean> => {
      const q =
        kind === 'package'
          ? supabase.from('customer_packages').select('id', { count: 'exact', head: true }).eq('package_id', id!)
          : supabase.from('customer_memberships').select('id', { count: 'exact', head: true }).eq('membership_id', id!);
      const { count, error } = await q;
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
}
