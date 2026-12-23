import { LockArea } from '@/features/plan/PlanLock';
import { LoyaltyScreen } from '@/features/prepaid/LoyaltyScreen';

export default function LoyaltyRoute() {
  return (
    <LockArea feature="loyalty">
      <LoyaltyScreen />
    </LockArea>
  );
}
