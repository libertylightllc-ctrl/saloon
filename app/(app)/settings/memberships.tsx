import { LockArea } from '@/features/plan/PlanLock';
import { MembershipsScreen } from '@/features/prepaid/MembershipsScreen';

export default function MembershipsRoute() {
  return (
    <LockArea feature="memberships">
      <MembershipsScreen />
    </LockArea>
  );
}
