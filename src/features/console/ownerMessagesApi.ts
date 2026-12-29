/** Emails a platform owner writes to a salon owner in the Console (owner, 29 Dec 2026, migration 246). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export type MailState = 'waiting' | 'handed' | 'delayed' | 'delivered' | 'spam' | 'bounced' | 'failed';

export interface OwnerMail {
  id: string;
  to: string;
  subject: string;
  body: string;
  language: string;
  state: MailState;
  state_at: string;
  reason: string | null;
  created_at: string;
}

export interface OwnerMails {
  /** The owner's address now; none once they deleted their account. */
  to: string | null;
  /** They said yes to marketing emails. */
  marketing_ok: boolean;
  /** Emails left today (20 on one Dubai day). */
  left: number;
  messages: OwnerMail[];
}

const KEY = (business: string) => ['platform', 'owner-mails', business];
/** Looked at again while an email is on its way, for the first minutes only. */
const MOVING: readonly MailState[] = ['waiting', 'handed'];

export function useOwnerMails(business: string) {
  return useQuery({
    queryKey: KEY(business),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_owner_messages', { p_business: business });
      if (error) throw error;
      return data as unknown as OwnerMails;
    },
    refetchInterval: ({ state }) => {
      const last = state.data?.messages[0];
      return last && MOVING.includes(last.state) && Date.now() - Date.parse(last.created_at) < 3 * 60_000 ? 4_000 : false;
    },
  });
}

export interface NewOwnerMail {
  /** Made once for one press, so a second try can never send twice. */
  id: string;
  business: string;
  to: string;
  subject: string;
  body: string;
}

export function useSendOwnerMail() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (m: NewOwnerMail) => {
      const { error } = await supabase.rpc('admin_send_owner_message', { p_id: m.id, p_business: m.business, p_to: m.to, p_subject: m.subject, p_body: m.body });
      if (error) throw error;
    },
    onSuccess: (_, m) =>
      Promise.all([KEY(m.business), ...['coming-up', 'audit', 'activity', 'salons'].map((k) => ['platform', k])].map((queryKey) => client.invalidateQueries({ queryKey }))),
  });
}
