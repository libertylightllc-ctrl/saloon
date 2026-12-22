import { LockArea } from '@/features/plan/PlanLock';
import { LeaveTypesScreen } from '@/features/leave/LeaveTypesScreen';

export default function LeaveTypesRoute() {
  return (
    <LockArea feature="leave">
      <LeaveTypesScreen />
    </LockArea>
  );
}
