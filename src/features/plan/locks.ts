/**
 * What the salon's plan does not include (22 Dec 2026). The database decides (plan_status.locked) and refuses new records
 * itself; the app uses this to show "Part of Advanced" in place of a way to add them. What is already there is never
 * hidden: lists and records open as before.
 */
import { useWorkspace } from '@/features/auth/session';

import { usePlanStatus, type LockedFeature } from './api';

/** Says whether a feature is locked for this salon. Nothing is locked while the plan is still loading. */
export function useLocked(): (feature: LockedFeature) => boolean {
  const { business } = useWorkspace();
  const locked = usePlanStatus(business.id).data?.locked;
  return (feature) => locked?.includes(feature) ?? false;
}
