/** The Console's alerts (new salon alert, 29 Dec 2026): the list, the number on the bell, and this login's phones. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useIsPlatformAdmin } from '@/features/plan/api';
import { supabase } from '@/lib/supabase';

import type { ConsoleAlertFacts } from './alertWords';

export interface ConsoleAlerts {
  alerts: (ConsoleAlertFacts & { new: boolean })[];
  phones: { endpoint: string; label: string | null; since: string }[];
}

const NEWS = ['platform', 'console-news'];
export const CONSOLE_ALERTS = ['platform', 'console-alerts'];

/** How many came since this login last looked; platform owners only, 0 for everyone else. */
export function useConsoleNews(): number {
  const admin = useIsPlatformAdmin();
  const news = useQuery({
    queryKey: NEWS,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_console_news');
      if (error) throw error;
      return data;
    },
    enabled: admin.data === true,
    refetchInterval: 2 * 60_000,
  });
  return admin.data === true ? (news.data ?? 0) : 0;
}

export function useConsoleAlerts() {
  return useQuery({
    queryKey: CONSOLE_ALERTS,
    queryFn: async (): Promise<ConsoleAlerts> => {
      const { data, error } = await supabase.rpc('admin_console_alerts');
      if (error) throw error;
      return data as unknown as ConsoleAlerts;
    },
    refetchInterval: 2 * 60_000,
  });
}

/** The list was looked at: the bell's number goes. */
export function useConsoleSeen() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('admin_console_seen');
      if (error) throw error;
    },
    onSuccess: () => client.setQueryData(NEWS, 0),
  });
}
