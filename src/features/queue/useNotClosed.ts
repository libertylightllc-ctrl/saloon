import { useQuery } from '@tanstack/react-query';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { branchToday } from '@/lib/branchDay';
import { can } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

import { APPOINTMENT_SELECT, type Appointment } from './api';
import { closeWays, isNotClosed, OPEN_STATUSES } from './notClosed';
import { useTakesPayment } from './useTakesPayment';

/** Which buttons this login has for an old visit. */
export function useCloseWays() {
  const { role, employeeId, branch } = useWorkspace();
  const pay = useTakesPayment();
  // Another branch's visit is closed in that branch.
  return (item: Appointment) => (item.branch_id !== branch.id ? [] : closeWays(item, { role, employeeId: employeeId ?? null, takesPayment: pay.can(item) }));
}

/** The branch's visits from earlier days that nobody finished and this login may close, the oldest first. */
export function useNotClosed(): Appointment[] {
  const { business, branch, role } = useWorkspace();
  const today = branchToday(business.timezone);
  const ways = useCloseWays();
  const query = useQuery({
    enabled: can(role, 'addToQueue'),
    queryKey: [...keys.appointments(branch.id), 'notClosed', today],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('branch_id', branch.id)
        .in('status', [...OPEN_STATUSES])
        .lt('business_date', today)
        .order('scheduled_at');
      if (error) throw error;
      return data as unknown as Appointment[];
    },
  });
  return (query.data ?? []).filter((a) => isNotClosed(a, today) && ways(a).length > 0);
}
