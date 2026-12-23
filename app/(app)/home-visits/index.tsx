import { Allowed } from '@/features/auth/Allowed';
import { HomeVisitsScreen } from '@/features/home/HomeVisitsScreen';

export default function HomeVisitsRoute() {
  return (
    <Allowed cap="viewQueue">
      <HomeVisitsScreen />
    </Allowed>
  );
}
