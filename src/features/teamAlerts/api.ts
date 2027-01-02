/**
 * Alerts about the team (2 Jan 2027): "not in yet", clock-ins, clock-outs and new devices. Each owner and manager has
 * switches of their own; the minutes belong to the branch and only the owner changes them (migration 258).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useWorkspace } from '@/features/auth/session';
import type { Role } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

/** What the owner may choose: so many minutes after the shift began. */
export const AFTER_MINUTES = [5, 10, 15, 30, 60] as const;

export interface TeamAlerts {
  not_in: boolean;
  clocked_in: boolean;
  clocked_out: boolean;
  new_device: boolean;
  after_min: number;
  /** The branch counts somebody as late after so many minutes; the alert never comes before that. */
  late_min: number;
  /** The plan has Attendance. */
  attendance: boolean;
  /** Somebody clocked in during the last 14 days. */
  clock_in_used: boolean;
  /** The card on Home is still to be shown. */
  tell: boolean;
}
export type TeamAlertsChange = Partial<Pick<TeamAlerts, 'not_in' | 'clocked_in' | 'clocked_out' | 'new_device' | 'after_min'>> & { told?: true };

/** Only the owner and managers get them; the database refuses everybody else. */
export const getsTeamAlerts = (role: Role) => role === 'owner' || role === 'manager';

const key = (branchId: string, memberId: string) => ['team-alerts', branchId, memberId] as const;

export function useTeamAlerts(enabled = true) {
  const { branch, member, role } = useWorkspace();
  return useQuery({
    enabled: enabled && getsTeamAlerts(role),
    queryKey: key(branch.id, member.id),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('team_alerts', { p_branch: branch.id });
      if (error) throw error;
      return data as unknown as TeamAlerts;
    },
  });
}

export function useSaveTeamAlerts() {
  const { branch, member } = useWorkspace();
  const client = useQueryClient();
  const queryKey = key(branch.id, member.id);
  return useMutation({
    mutationFn: async (change: TeamAlertsChange) => {
      const { data, error } = await supabase.rpc('save_team_alerts', { p_branch: branch.id, p: change });
      if (error) throw error;
      return data as unknown as TeamAlerts;
    },
    // The switch moves at once, and back again if it could not be saved.
    onMutate: async ({ told, ...change }) => {
      await client.cancelQueries({ queryKey });
      const before = client.getQueryData<TeamAlerts>(queryKey);
      if (before) client.setQueryData(queryKey, { ...before, ...change, ...(told ? { tell: false } : {}) });
      return { before };
    },
    onError: (_error, _change, context) => client.setQueryData(queryKey, context?.before),
    onSuccess: (saved) => client.setQueryData(queryKey, saved),
  });
}
