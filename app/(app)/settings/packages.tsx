import { LockArea } from '@/features/plan/PlanLock';
import { PackagesScreen } from '@/features/prepaid/PackagesScreen';

export default function PackagesRoute() {
  return (
    <LockArea feature="packages">
      <PackagesScreen />
    </LockArea>
  );
}
