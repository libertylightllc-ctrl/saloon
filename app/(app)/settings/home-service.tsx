import { HomeServiceScreen } from '@/features/home/HomeServiceScreen';
import { LockArea } from '@/features/plan/PlanLock';

export default function HomeServiceRoute() {
  return (
    <LockArea feature="home_service">
      <HomeServiceScreen />
    </LockArea>
  );
}
