import { Stack } from 'expo-router';
import type { ReactNode } from 'react';

import type { LockedFeature } from '@/features/plan/api';
import { LockArea } from '@/features/plan/PlanLock';
import { can, type Capability } from '@/lib/permissions';

import { NoAccess } from './NoAccess';
import { useWorkspace } from './session';

/** A screen only some logins may open (any one of `cap` is enough); anyone else is told they have no access. */
export function Allowed({ cap, children }: { cap: Capability | Capability[]; children: ReactNode }) {
  const { role, rules } = useWorkspace();
  const caps = Array.isArray(cap) ? cap : [cap];
  if (!caps.some((c) => can(role, c, rules))) return <NoAccess />;
  return <>{children}</>;
}

/**
 * A stack of screens only some logins may open; anyone else is told they have no access. `feature`: when the salon's
 * plan does not include it, every page opens with "Part Of Advanced" on top.
 */
export function AllowedStack({ cap, feature }: { cap: Capability | Capability[]; feature?: LockedFeature }) {
  const pages = <Stack screenOptions={{ headerShown: false }} />;
  return <Allowed cap={cap}>{feature ? <LockArea feature={feature}>{pages}</LockArea> : pages}</Allowed>;
}
