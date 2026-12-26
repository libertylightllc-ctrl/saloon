import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { Tables } from '@/lib/database.types';
import { withAddOnOrder } from './addOnOrder';
import { asJson, supabase } from '@/lib/supabase';
import type { LinePeople, StaffName } from './staff';

export type PaymentMethod = 'cash' | 'card' | 'wallet';

export { staffNames } from './staff';
/** A sale in the list, with who did the work (the sale's person and each line's). */
export type Sale = Tables<'sales'> & {
  employees: StaffName;
  sale_lines: LinePeople[];
};
/** The bather's part of a line (Release 6B); null: one person did it. */
export type LineShare = Pick<Tables<'sale_line_shares'>, 'employee_id' | 'share_bps' | 'commission_minor'> & { employees: StaffName };
export type SaleDetail = Tables<'sales'> & {
  sale_lines: (Tables<'sale_lines'> & { employees: StaffName; pets: { name: string } | null; sale_line_shares?: LineShare | null })[];
  sale_payments: Tables<'sale_payments'>[];
  refunds: Tables<'refunds'>[];
  employees: StaffName;
  /** Which kind of salon sold it: a pet salon's receipt says "Pet Parent". */
  branches?: { mode: string } | null;
  /** The customer's number (Release 3.1, H 27: "C-0042" on receipts); null for a walk-in. */
  customer_no: { number: number | null } | null;
  /** Whose the tip is (the sale's page only). */
  tip_person?: StaffName;
};

/**
 * The select for a sale with its staff (sales has two links to employees: the person and the tip) and the customer's
 * number (aliased: the WhatsApp receipt also embeds customers for the phone).
 */
export const SALE_WITH_STAFF =
  '*, sale_lines(*, employees(full_name), pets(name), sale_line_shares(employee_id, share_bps, commission_minor, employees(full_name))), sale_payments(*), refunds(*), employees!sales_employee_id_fkey(full_name), customer_no:customers!sales_customer_id_fkey(number), branches(mode)';

export interface SaleLineInput {
  /** Release 3: a package or a month of a membership sold; a package session or a membership visit used. */
  kind:
    | 'service'
    | 'retail'
    | 'custom'
    | 'gift_card'
    | 'package'
    | 'membership'
    | 'package_use'
    | 'membership_use';
  /** A line typed at the till: what it is for tax (else the salon's usual kind of service). */
  tax_category?: string;
  service_id?: string;
  item_id?: string;
  name?: string;
  unit_price_minor?: number;
  /** A service's price changed at checkout. */
  price_minor?: number;
  qty: number;
  employee_id?: string | null;
  /** Release 6B: who bathed the pet (empty: nobody else), and the bath's part when a manager or the owner changed it. */
  bather_id?: string | null;
  bath_bps?: number;
  package_id?: string;
  membership_id?: string;
  /** The customer's own membership: its next month paid, or a visit used. */
  customer_membership_id?: string;
  customer_package_item_id?: string;
  /** A session of the package sold on this sale: that line's number (from 1). */
  package_line?: number;
  /** A service with the customer's membership's % off. */
  membership_off?: string;
  /** Release 6: the pet's booking, or without one the pet, or only its size. */
  appointment_id?: string;
  pet_id?: string;
  pet_size?: string;
  pet_coat?: string;
  /** Release 7: the service's add-ons; the server makes their lines. */
  option_ids?: string[];
}

export interface SaleInput {
  client_ref: string;
  appointment_id?: string | null;
  /** Several pets' bookings paid together (Release 6). */
  appointment_ids?: string[];
  customer_id?: string | null;
  employee_id?: string | null;
  lines: SaleLineInput[];
  discount_minor?: number;
  tip_minor?: number;
  /** Who the tip is for (always sent since 25 Dec 2026); a shared pet service: the groomer, and the bather's part. */
  tip_employee_id?: string;
  /** This app names every tip: without anyone to name, the sale is refused (tip_person_required). */
  tip_named?: boolean;
  tip_bather_id?: string;
  tip_bather_minor?: number;
  payments: { method: PaymentMethod; amount_minor: number }[];
  /** Manager approvals (PIN) for a discount above the limit or a changed price. */
  approvals?: { discount?: string; price_change?: string };
  /** A manager's reasons for the same. */
  discount_reason?: string;
  price_reason?: string;
  /** Part of the bill paid with a gift card. */
  gift_card?: { code: string; amount_minor: number };
  /** The stamp card's reward on this line (from 1). */
  stamp_reward?: { line: number };
  /** Points used: whole rewards only. */
  points_use?: number;
  /** A home visit's cash is in the drawer already, not with the stylist (Release 4, the front desk). */
  cash_in_drawer?: boolean;
}

/** What the customer has left after the sale (Release 3), for the receipt and WhatsApp. */
export interface SaleBenefits {
  packages?: {
    id: string;
    name: string;
    valid_until?: string | null;
    holder_name?: string;
    left: number;
    items: { id: string; name: string; left: number }[];
    terms?: string | null;
  }[];
  /** `price_minor`: the next payment (sales from migration 189 on). `terms`: the plan's terms (Release 3.1), printed on the receipt. */
  memberships?: {
    id: string;
    name: string;
    benefit: string;
    due_on: string;
    visits_left?: number | null;
    price_minor?: number | null;
    terms?: string | null;
  }[];
  stamps?: { have: number; needed: number; earned: number; used: number };
  points?: {
    have: number;
    earned: number;
    used: number;
    used_minor: number;
    /** What points are worth, kept with the sale (from migration 189 on). */
    reward_points?: number | null;
    reward_minor?: number | null;
    min?: number | null;
  };
}

export interface SaleResult {
  sale_id: string;
  number: number;
  total_minor: number;
  vat_minor: number;
  deposit_applied_minor: number;
  due_minor: number;
  warnings: string[];
  /** The receipt number ("PC-000123"); older servers send none. */
  receipt_no?: string | null;
  /** Gift cards sold on this sale, with the codes to hand to the customer. */
  gift_cards?: { code: string; amount_minor: number; token?: string; expires_on?: string }[] | null;
  gift_card_minor?: number;
  cash_rounding_minor?: number;
  /** tax, no_tax or payment_record (tax by country). */
  mode?: 'tax' | 'no_tax' | 'payment_record' | null;
  benefits?: SaleBenefits;
  /** A home visit (Release 4): the travel fee as paid, and the cash the stylist keeps until it is handed in. */
  travel_fee_minor?: number;
  stylist_cash_minor?: number;
}

/** A gift card's balance, by its code (gift_card_balance). */
export interface GiftCardBalance {
  code: string;
  balance_minor: number;
  initial_minor: number;
  status: string;
  /** The last day it can be used, when it has one. */
  expires_on?: string | null;
  expired?: boolean;
}

export async function giftCardBalance(branchId: string, code: string): Promise<GiftCardBalance> {
  const { data, error } = await supabase.rpc('gift_card_balance', {
    p_branch: branchId,
    p_code: code,
  });
  if (error) throw error;
  return data as unknown as GiftCardBalance;
}

export function useCreateSale(businessId: string, branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaleInput): Promise<SaleResult> => {
      const { data, error } = await supabase.rpc('create_sale', {
        p: asJson({ ...input, branch_id: branchId }),
      });
      if (error) throw error;
      return data as unknown as SaleResult;
    },
    onSuccess: () => {
      for (const queryKey of [
        keys.sales(branchId),
        keys.dashboard(branchId),
        keys.appointments(branchId),
        keys.customers(businessId),
        keys.stock(branchId),
      ]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useRecentSales(branchId: string) {
  return useQuery({
    queryKey: keys.sales(branchId),
    queryFn: async (): Promise<Sale[]> => {
      const { data, error } = await supabase
        .from('sales')
        .select('*, employees!sales_employee_id_fkey(full_name), sale_lines(employees(full_name), sale_line_shares(employees(full_name)))')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return data as unknown as Sale[];
    },
  });
}

export function useSale(saleId: string | undefined) {
  return useQuery({
    enabled: Boolean(saleId),
    queryKey: keys.sale(saleId ?? ''),
    queryFn: async (): Promise<SaleDetail> => {
      const { data, error } = await supabase
        .from('sales')
        .select(`${SALE_WITH_STAFF}, tip_person:employees!sales_tip_employee_id_fkey(full_name)`)
        .eq('id', saleId!)
        .single();
      if (error) throw error;
      return withAddOnOrder(data as unknown as SaleDetail);
    },
  });
}

export function useRefundSale(branchId: string, businessId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      sale_id: string;
      amount_minor: number;
      method: PaymentMethod;
      reason: string;
      idempotency_key: string;
      restock?: boolean;
      /** Also refund the stylist's tip (only what goes past the services and products comes out of it). */
      refund_tip?: boolean;
      /** A manager's or the owner's PIN approval (front desk; a manager refunding their own sale). */
      approval_id?: string;
      /** Give back the points this sale used, in proportion to the money refunded (Release 3.1). */
      give_back_points?: boolean;
    }) => {
      const { data, error } = await supabase.rpc('refund_sale', { p: asJson(input) });
      if (error) throw error;
      return data;
    },
    onSuccess: (_, input) => {
      void client.invalidateQueries({ queryKey: keys.sale(input.sale_id) });
      void client.invalidateQueries({ queryKey: keys.sales(branchId) });
      void client.invalidateQueries({ queryKey: keys.dashboard(branchId) });
      void client.invalidateQueries({ queryKey: keys.stock(branchId) });
      void client.invalidateQueries({ queryKey: keys.closing(branchId) });
      // Points given back, stamps and visits taken back: the customer's balances change.
      void client.invalidateQueries({ queryKey: ['refund-loyalty', branchId] });
      if (businessId) void client.invalidateQueries({ queryKey: keys.customers(businessId) });
    },
  });
}
