/** Vaccinations that end in a month (Release 6), and the reminder sent from the salon's own WhatsApp. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { messageLanguage } from '@/features/queue/bookingMessage';
import { formatBusinessDate, type BusinessDate, type MonthKey } from '@/lib/dates';
import { i18n, loadLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

export interface VaccinationDue {
  id: string;
  pet_id: string;
  pet_name: string;
  name: string;
  expires_on: BusinessDate;
  reminded_at: string | null;
  customer_id: string;
  customer_name: string;
  language: string | null;
  /** Null: none, or this login may not see numbers. */
  phone: string | null;
}

export function useVaccinationsDue(businessId: string, branchId: string, month: MonthKey, receiptLanguage: string | null) {
  return useQuery({
    queryKey: [...keys.pets(businessId), 'due', branchId, month],
    queryFn: async (): Promise<VaccinationDue[]> => {
      const { data, error } = await supabase.rpc('vaccinations_due', { p_branch: branchId, p_month: `${month}-01` });
      if (error) throw error;
      const rows = data as unknown as VaccinationDue[];
      // The words are ready before the tap, so WhatsApp opens in it (browsers block it otherwise).
      const languages = new Set(rows.map((r) => messageLanguage({ language: r.language, receipt_language: receiptLanguage })));
      await Promise.all([...languages].map((l) => loadLanguage(l)));
      return rows;
    },
  });
}

/** The reminder in the Pet Parent's language. */
export function dueMessage(row: VaccinationDue, salon: string, receiptLanguage: string | null): string {
  const language = messageLanguage({ language: row.language, receipt_language: receiptLanguage });
  return i18n.getFixedT(language)('pets.due.message', {
    name: row.customer_name,
    pet: row.pet_name,
    vaccine: row.name,
    date: formatBusinessDate(row.expires_on, 'd MMMM yyyy', language),
    salon,
  });
}

export function useLogVaccinationMessage(businessId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('log_vaccination_message', { p_id: id });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.pets(businessId) }),
  });
}
