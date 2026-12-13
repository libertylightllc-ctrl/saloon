/**
 * Pilot applications (the website's pilot sign-up form), for the platform owner: the list and the count of New ones. Kept apart
 * from the console's data file so the salon screens that show the count (home bell, menu, notifications) don't
 * pull the whole console into every page's download (speed project, 13 Dec 2026).
 */
import { useQuery } from '@tanstack/react-query';

import { useIsPlatformAdmin } from '@/features/plan/api';
import { supabase } from '@/lib/supabase';

export interface PilotApplication {
  id: string;
  name: string;
  salon_name: string;
  emirate: string;
  area: string | null;
  salon_type: string;
  staff_count: number;
  whatsapp: string;
  language: string;
  whatsapp_ok: boolean;
  status: 'new' | 'approved' | 'declined';
  code: string | null;
  created_at: string;
  decided_at: string | null;
}

const pilotApplications = {
  queryKey: ['platform', 'pilot-applications'],
  queryFn: async (): Promise<PilotApplication[]> => {
    const { data, error } = await supabase.rpc('admin_pilot_applications');
    if (error) throw error;
    return (data ?? []) as unknown as PilotApplication[];
  },
};

export function usePilotApplications() {
  return useQuery(pilotApplications);
}

/**
 * How many applications are still New, for the badges (owner's fix list A1: the Pilot tab, More, the sidebar, the
 * bell, the browser tab): platform owners only, looked at again every 2 minutes; 0 for everyone else. Approving or
 * declining one refreshes it at once (the decision refreshes every platform query).
 */
export function useNewPilotApplications(): number {
  const admin = useIsPlatformAdmin();
  const apps = useQuery({ ...pilotApplications, enabled: admin.data === true, refetchInterval: 2 * 60_000 });
  return admin.data === true ? (apps.data ?? []).filter((a) => a.status === 'new').length : 0;
}
