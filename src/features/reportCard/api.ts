/**
 * A pet's report card (Release 6B): a note for the Pet Parent and a suggested next date, behind a private link that works
 * for 30 days. The groomers' own notes and warnings are never on it.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { messageKey } from '@/features/queue/messageApi';
import type { BusinessDate } from '@/lib/dates';
import { asJson, supabase } from '@/lib/supabase';
import type { Mode } from '@/theme';

export interface ReportCard {
  token?: string;
  note?: string | null;
  next_on?: BusinessDate | null;
  link_ends_at?: string;
  /** The link still works. */
  open?: boolean;
  /** The pet's own time between visits from today, else the salon's; null: it has none. */
  suggested_next_on: BusinessDate | null;
}

const cardKey = (id: string) => ['report-card', id] as const;

export function useReportCard(id: string) {
  return useQuery({
    queryKey: cardKey(id),
    queryFn: async (): Promise<ReportCard> => {
      const { data, error } = await supabase.rpc('report_card', { p_id: id });
      if (error) throw error;
      return data as unknown as ReportCard;
    },
  });
}

export function useSaveReportCard(messageId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; note: string; next_on: BusinessDate | null }) => {
      const { error } = await supabase.rpc('save_report_card', { p: asJson(input) });
      if (error) throw error;
    },
    // Waited for: the message under the card has its link before anyone can tap Send.
    onSettled: (_d, _e, { id }) =>
      Promise.all([client.invalidateQueries({ queryKey: cardKey(id) }), client.invalidateQueries({ queryKey: messageKey(messageId) })]),
  });
}

export interface ReadyPet {
  id: string;
  name: string;
}

/** The pets that are ready and still here: this one, and the others of its booking. */
export function useReadyPets(item: { id: string; branch_id: string; group_id: string | null }) {
  return useQuery({
    queryKey: [...keys.appointments(item.branch_id), 'ready-pets', item.id],
    queryFn: async (): Promise<ReadyPet[]> => {
      const all = supabase.from('appointments').select('id, pets(name)').not('pet_id', 'is', null).not('ready_at', 'is', null).is('picked_up_at', null);
      const { data, error } = await (item.group_id ? all.eq('group_id', item.group_id) : all.eq('id', item.id)).order('scheduled_at').order('id');
      if (error) throw error;
      return (data as unknown as { id: string; pets: { name: string } | null }[]).map((a) => ({ id: a.id, name: a.pets?.name ?? '' }));
    },
  });
}

export interface PublicReportCard {
  pet_name: string;
  visited_on: BusinessDate;
  note: string | null;
  next_on: BusinessDate | null;
  language: string | null;
  salon: { business_name: string; branch_name: string; mode: Mode; logo_path: string | null; slug: string | null };
}

const TOKEN = /^[A-Za-z0-9_-]{24}$/;

/** What the link shows; null when it is wrong or its 30 days are over. No sign-in needed. */
export function usePublicReportCard(token: string) {
  return useQuery({
    queryKey: ['public-report-card', token],
    queryFn: async (): Promise<PublicReportCard | null> => {
      if (!TOKEN.test(token)) return null;
      const { data, error } = await supabase.rpc('public_report_card', { p_token: token });
      if (error) throw error;
      return (data as unknown as PublicReportCard | null) ?? null;
    },
  });
}
