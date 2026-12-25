/**
 * Pets Due (Release 6B): pets whose time since the last finished visit has passed and that have no booking, one line for
 * each Pet Parent. The message goes out from the salon's own WhatsApp; Saloqo sends nothing by itself.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { messageLanguage, salonName } from '@/features/queue/bookingMessage';
import type { BusinessDate } from '@/lib/dates';
import { i18n, loadLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

import type { Kind } from './petRules';

export interface DuePet {
  id: string;
  name: string;
  kind: Kind;
  last_on: BusinessDate;
  due_on: BusinessDate;
  branch_id: string;
  branch_name: string;
}
export interface DueParent {
  customer_id: string;
  customer_name: string;
  language: string | null;
  phone: string | null;
  /** This login may not see numbers. */
  phone_hidden: boolean;
  pets: DuePet[];
}

/** `all`: every branch's (the owner only). */
export function usePetsDue(businessId: string, branchId: string, all: boolean, receiptLanguage: string | null, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...keys.pets(businessId), 'rebook', all ? 'all' : branchId],
    queryFn: async (): Promise<DueParent[]> => {
      const { data, error } = await supabase.rpc('pets_due', { p_branch: branchId, p_all: all });
      if (error) throw error;
      const rows = data as unknown as DueParent[];
      // The words are ready before the tap, so WhatsApp opens in it (browsers block it otherwise).
      const languages = new Set(rows.map((r) => messageLanguage({ language: r.language, receipt_language: receiptLanguage })));
      await Promise.all([...languages].map((l) => loadLanguage(l)));
      return rows;
    },
  });
}

/** The reminder in the Pet Parent's language: all their pets in one message, and how to say no to the next one. */
export function rebookMessage(row: DueParent, business: string, receiptLanguage: string | null): string {
  const language = messageLanguage({ language: row.language, receipt_language: receiptLanguage });
  const branches = new Set(row.pets.map((p) => p.branch_name));
  return i18n.getFixedT(language)('pets.rebook.message', {
    name: row.customer_name,
    pets: row.pets.map((p) => p.name).join(', '),
    salon: salonName({ business_name: business, branch_name: branches.size === 1 ? [...branches][0]! : business }),
  });
}

/** "Reminded": who and when are saved, and the pets leave the list for two weeks. `undo` takes back today's. */
export function useMarkReminded(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { branchId: string; customerId: string; all: boolean; undo?: boolean }) => {
      const { error } = await supabase.rpc('mark_pets_reminded', { p_branch: v.branchId, p_customer: v.customerId, p_undo: v.undo ?? false, p_all: v.all });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.pets(businessId) }),
  });
}

/** "No Reminders" on a Pet Parent's card. */
export function useNoReminders(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: { customerId: string; on: boolean }) => {
      const { error } = await supabase.rpc('set_no_reminders', { p_customer: v.customerId, p_on: v.on });
      if (error) throw error;
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.pets(businessId) });
      void client.invalidateQueries({ queryKey: keys.customers(businessId) });
    },
  });
}
