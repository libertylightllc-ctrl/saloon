import { LockArea } from '@/features/plan/PlanLock';
import { WaitlistScreen } from '@/features/waitlist/WaitlistScreen';

export default function WaitlistRoute() {
  return (
    <LockArea feature="waitlist">
      <WaitlistScreen />
    </LockArea>
  );
}
