/** Keeps the app's list of business days fresh: a new day, a changed Day Ends At, or a special night. */
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useSession } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';

import { fetchBranchDays } from './api';

export function useBranchDays(branchId: string) {
  const { setDays } = useSession();
  const answer = useQuery({
    queryKey: [...keys.hours(branchId), 'branch-days'],
    queryFn: () => fetchBranchDays(branchId),
    refetchInterval: 60 * 60_000,
  }).data;
  useEffect(() => {
    if (answer) setDays(answer);
  }, [answer, setDays]);
}
