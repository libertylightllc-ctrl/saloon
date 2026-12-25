/**
 * A customer's packages, memberships, stamps and points (Release 3): what they can use at checkout, what the customer
 * page shows, and the owner's and managers' steps on them (refund unused sessions, extend, sharing, cancel, change
 * stamps or points by hand). Each step is one database function that also writes the books and the activity log.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';

import type { MembershipBenefit, StampReward } from './api';

/** held (Release 3.1): a paid month running while a travel pause covers today ("Paused Until …"); nothing can be used. */
export type MembershipState = 'active' | 'grace' | 'paused' | 'held' | 'cancelled';
export type PackageStatus = 'active' | 'used_up' | 'expired' | 'refunded' | 'cancelled';
/** How money goes back (never by bank: that is for paying suppliers and staff). */
export type RefundMethod = 'cash' | 'card' | 'wallet';
export type LoyaltyKind = 'stamps' | 'points';

export interface SessionsLeft {
  id: string;
  service_id?: string;
  name: string;
  sessions: number;
  left: number;
  used?: number;
  refunded?: number;
  expired?: number;
  /** The pet sizes these sessions are for (Release 6); null: every size. */
  sizes?: string[] | null;
  /** The customer page: what was paid for these sessions, tax included. */
  paid_minor?: number;
}

/**
 * What `n` sessions are worth after `done` (exact shares: session k is floor(V·k/N) − floor(V·(k−1)/N), so all N add
 * up to V), as sessions_value in the database.
 */
export function sessionsValue(value: number, sessions: number, done: number, n: number): number {
  if (sessions <= 0) return 0;
  const at = (k: number) => Number((BigInt(value) * BigInt(Math.min(k, sessions))) / BigInt(sessions));
  return at(done + n) - at(done);
}

/** A package's unused sessions at their exact share of what was paid (the refund). */
export const unusedValue = (items: SessionsLeft[]) =>
  items.reduce((sum, i) => sum + sessionsValue(i.paid_minor ?? 0, i.sessions, i.sessions - i.left, i.left), 0);

/** Checkout: a package this customer may use here today (their own, or one shared with them). */
export interface UsablePackage {
  id: string;
  name: string;
  valid_until: BusinessDate | null;
  holder_id: string;
  holder_name: string;
  shared: boolean;
  items: SessionsLeft[];
}

export interface UsableMembership {
  id: string;
  name: string;
  benefit: MembershipBenefit;
  state: MembershipState;
  due_on: BusinessDate;
  visits_per_month: number | null;
  visits_left: number | null;
  percent_bps: number | null;
  all_services: boolean;
  service_ids: string[];
  monthly_price_minor: number;
  /** Active or in its grace days, at a branch on its list. */
  usable: boolean;
}

export interface LoyaltyNow {
  stamps_on: boolean;
  stamps: number;
  stamps_needed: number;
  stamp_reward?: StampReward;
  stamp_reward_bps?: number | null;
  reward_ready?: boolean;
  stamp_service_ids?: string[];
  next_stamp_expiry: BusinessDate | null;
  points_on: boolean;
  points: number;
  points_min?: number;
  points_reward_points: number;
  points_reward_minor: number;
  points_per_unit?: number;
  points_ready?: boolean;
  history?: { kind: LoyaltyKind; delta: number; reason: string; date: BusinessDate; note: string | null }[];
}

export interface CustomerBenefits {
  customer_id: string;
  packages: UsablePackage[];
  memberships: UsableMembership[];
  /** Null: loyalty is off, or not at this branch. */
  loyalty: LoyaltyNow | null;
}

/** The customer page: everything they have had, newest first, with what is left. */
export interface CustomerPackage {
  id: string;
  name: string;
  terms?: string | null;
  status: PackageStatus;
  /** Brought in from another app (Release 5B): no sale and no receipt behind it. */
  imported?: boolean;
  starts_on: BusinessDate;
  valid_until: BusinessDate | null;
  paid_minor: number;
  holder_id: string;
  holder_name: string;
  shareable: boolean;
  /** Active and ending within 14 days: the WhatsApp reminder. */
  ends_soon: boolean;
  users: { id: string; name: string }[];
  items: SessionsLeft[];
}

export interface CustomerMembership {
  id: string;
  name: string;
  benefit: MembershipBenefit;
  state: MembershipState;
  status: 'active' | 'cancelled';
  starts_on: BusinessDate;
  due_on: BusinessDate;
  grace_days: number;
  visits_per_month: number | null;
  visits_left: number | null;
  percent_bps: number | null;
  monthly_price_minor: number;
  cancelled_on: BusinessDate | null;
  /** Due within 7 days: the WhatsApp reminder. */
  due_soon: boolean;
  /** This month's payment, tax included, when it can be refunded (Refund This Month); null when there is none. */
  month_refund_minor: number | null;
  /** Release 3.1 (H 31–32): the plan's rules as sold, and the membership's own details. */
  terms: string | null;
  notes: string | null;
  /** Unlimited: visits a day. */
  daily_limit: number | null;
  joining_fee_minor: number | null;
  /** Before these months are paid, only the owner can cancel (choice 5). */
  min_months: number | null;
  /** Months paid and not refunded. */
  months_paid: number;
  /** Pause days a year (null: no pauses), and those left this year. */
  max_pause_days: number | null;
  pause_days_left: number | null;
  /** The last paused day, while a pause covers today. */
  held_until: BusinessDate | null;
  /** Where and by whom it was first sold. */
  branch_name: string | null;
  sold_by: string | null;
  /** Each month paid, newest first, with its sale (a link to the sale page). */
  periods: MembershipPeriod[];
}

/** A month of a membership: starts_on up to the day before ends_on. */
export interface MembershipPeriod {
  id: string;
  starts_on: BusinessDate;
  ends_on: BusinessDate;
  paid_minor: number;
  refunded: boolean;
  sale_id: string;
  receipt_no: string | null;
}

export interface GiftBought {
  id: string;
  to: string;
  initial_minor: number;
  left_minor: number;
  created_at: string;
}

export interface CustomerBalances {
  /** The customer number (C-0042), the customer the link names now (a merged one: the kept one). */
  number: number;
  /** The language she booked in online, when she has. */
  language?: string | null;
  /** Money left on her own gift cards: not ones bought for someone else, nor past their last day. */
  gift_card_minor: number;
  /** Gift cards bought for someone else (their name is on the card). */
  gifts_bought?: GiftBought[];
  packages: CustomerPackage[];
  memberships: CustomerMembership[];
  loyalty: LoyaltyNow | null;
}

const balancesKey = (businessId: string, customerId: string, what: 'benefits' | 'balances', branchId: string) =>
  [...keys.customers(businessId), 'prepaid', customerId, what, branchId] as const;

/** What the customer can use at checkout here today. */
export function useCustomerBenefits(businessId: string, branchId: string, customerId: string | null) {
  return useQuery({
    enabled: Boolean(customerId),
    queryKey: balancesKey(businessId, customerId ?? '', 'benefits', branchId),
    queryFn: async (): Promise<CustomerBenefits> => {
      const { data, error } = await supabase.rpc('customer_benefits', { p_branch: branchId, p_customer: customerId! });
      if (error) throw error;
      return data as unknown as CustomerBenefits;
    },
  });
}

export function useCustomerBalances(businessId: string, branchId: string, customerId: string) {
  return useQuery({
    queryKey: balancesKey(businessId, customerId, 'balances', branchId),
    queryFn: async (): Promise<CustomerBalances> => {
      const { data, error } = await supabase.rpc('customer_balances', { p_branch: branchId, p_customer: customerId });
      if (error) throw error;
      return data as unknown as CustomerBalances;
    },
  });
}

type Fn =
  | 'refund_package'
  | 'extend_package'
  | 'set_package_users'
  | 'cancel_membership'
  | 'pause_membership'
  | 'adjust_loyalty'
  | 'return_session';

function useStep<I extends object, O = unknown>(businessId: string, branchId: string, fn: Fn) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: I): Promise<O> => {
      const { data, error } = await supabase.rpc(fn, { p: asJson({ ...input, branch_id: branchId }) });
      if (error) throw error;
      return data as O;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.customers(businessId) });
      void client.invalidateQueries({ queryKey: keys.prepaid(businessId) });
      void client.invalidateQueries({ queryKey: keys.dashboard(branchId) });
      void client.invalidateQueries({ queryKey: keys.closing(branchId) });
    },
  });
}

/** Refund a package's unused sessions at their exact share of what was paid; the package ends. Who may: as refunding a
 * sale (owner; manager with a reason, a second person's PIN on their own sale; front desk with a PIN). */
export const useRefundPackage = (businessId: string, branchId: string) =>
  useStep<
    { customer_package_id: string; method: RefundMethod; reason: string; idempotency_key: string; approval_id?: string },
    { refund_id: string; credit_note_no: string | null; amount_minor: number }
  >(businessId, branchId, 'refund_package');

/** Owner: a later end date (an ended package's sessions come back). */
export const useExtendPackage = (businessId: string, branchId: string) =>
  useStep<{ customer_package_id: string; valid_until: BusinessDate }>(businessId, branchId, 'extend_package');

/** Who else may use a shareable package: with a reason; the front desk with a manager's or the owner's PIN. */
export const useSetPackageUsers = (businessId: string, branchId: string) =>
  useStep<{ customer_package_id: string; customer_ids: string[]; reason: string; approval_id?: string }>(businessId, branchId, 'set_package_users');

/** Stop a membership renewing (owner or manager); with `refund`, this month's payment back, as refunding a sale. */
export const useCancelMembership = (businessId: string, branchId: string) =>
  useStep<
    {
      customer_membership_id: string;
      reason: string;
      refund: boolean;
      method?: RefundMethod;
      idempotency_key?: string;
      approval_id?: string;
    },
    { refund_id?: string; amount_minor?: number } | null
  >(businessId, branchId, 'cancel_membership');

/** Owner or manager (H 31): pause a running month for `days` from today, with a reason; the due date moves by the same
 * days, within the plan's pause days a year. */
export const usePauseMembership = (businessId: string, branchId: string) =>
  useStep<
    { customer_membership_id: string; days: number; reason: string },
    { paused_until: BusinessDate; due_on: BusinessDate; days_left: number }
  >(businessId, branchId, 'pause_membership');

/** Stamps or points by hand: a reason always; the front desk also needs a manager's or the owner's PIN. */
export const useAdjustLoyalty = (businessId: string, branchId: string) =>
  useStep<
    { customer_id: string; kind: LoyaltyKind; delta: number; reason: string; approval_id?: string },
    { stamps: number; points: number }
  >(businessId, branchId, 'adjust_loyalty');

/** Owner or manager: a session or membership visit used by mistake goes back, with a reason; its commission comes off. */
export const useReturnSession = (businessId: string, branchId: string) =>
  useStep<{ sale_line_id: string; reason: string }, { returned: true; value_minor: number; commission_minor: number }>(
    businessId,
    branchId,
    'return_session',
  );
