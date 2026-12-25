/**
 * Who holds what (prepaid_report, migration 190), as of today for the whole salon. The owner sees everything; a manager
 * the branches they work in, without what is owed; the accountant names and amounts without phone numbers.
 */
import { useQuery } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import type { BusinessDate } from '@/lib/dates';
import type { Minor } from '@/lib/money';
import { supabase } from '@/lib/supabase';

import type { MembershipState } from '../balances';

interface Holder {
  customer_id: string | null;
  customer: string | null;
  number: number | null;
  phone: string | null;
}

export interface PackageHolder extends Holder {
  id: string;
  package_id: string | null;
  name: string;
  branch: string;
  sold_on: BusinessDate;
  /** Brought in from another app on that day, not sold. */
  imported?: boolean;
  valid_until: BusinessDate | null;
  items: { name: string; sessions: number; left: number }[];
  left: number;
  /** The value of the sessions left, without tax; null for a manager. */
  owed_minor: Minor | null;
}

export interface MembershipHolder extends Holder {
  id: string;
  membership_id: string | null;
  name: string;
  branch: string;
  starts_on: BusinessDate;
  due_on: BusinessDate;
  price_minor: Minor;
  state: MembershipState;
  visits_left: number | null;
  visits_per_month: number | null;
}

export interface GiftHolder extends Holder {
  id: string;
  /** The code's last four letters: the code itself is as good as money. */
  ending: string;
  to: string | null;
  branch: string;
  sold_at: string;
  /** Brought in from another app: nobody bought it here, and the customer is its holder. */
  imported?: boolean;
  expires_on: BusinessDate | null;
  expired: boolean;
  initial_minor: Minor;
  left_minor: Minor;
}

export interface PointsHolder extends Holder {
  points: number | null;
  stamps: number | null;
  value_minor: Minor | null;
  last_purchase_at: string | null;
}

export interface PrepaidReportData {
  today: BusinessDate;
  packages: PackageHolder[];
  memberships: MembershipHolder[];
  gift_cards: GiftHolder[];
  /** Null while the salon has no loyalty. */
  points: PointsHolder[] | null;
  loyalty: { stamps_on: boolean; points_on: boolean; stamps_needed: number } | null;
  /** Owner and accountant: what is owed, and the same two accounts in the books. */
  owed: {
    packages_minor: Minor;
    gift_cards_minor: Minor;
    books_packages_minor: Minor;
    books_gift_cards_minor: Minor;
  } | null;
}

export function usePrepaidReport(businessId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.prepaid(businessId), 'report'],
    queryFn: async (): Promise<PrepaidReportData> => {
      const { data, error } = await supabase.rpc('prepaid_report', { p_business: businessId });
      if (error) throw error;
      return data as unknown as PrepaidReportData;
    },
  });
}
