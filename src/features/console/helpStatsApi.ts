import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

import type { AiDay } from './aiLimits';

/** The Console's help cards (Help A to Z, Part 5; admin_help_stats, migration 180). Test salons are left out. */
export interface HelpStats {
  misses: { question: string; language: string; role: string | null; source: string; at: string }[];
  not_helped: { article: string; no: number; yes: number }[];
  asks: { feature: string; country: string; salons: number }[];
  ai_today: AiDay[];
}

export function useHelpStats(days = 30) {
  return useQuery({
    queryKey: ['platform', 'help-stats', days],
    queryFn: async (): Promise<HelpStats> => {
      const { data, error } = await supabase.rpc('admin_help_stats', { p_days: days });
      if (error) throw error;
      return data as unknown as HelpStats;
    },
  });
}
