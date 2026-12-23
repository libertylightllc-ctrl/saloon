import { Allowed } from '@/features/auth/Allowed';
import { CommissionScreen } from '@/features/commission/CommissionScreen';

export default function CommissionRoute() {
  return (
    <Allowed cap="viewReports">
      <CommissionScreen />
    </Allowed>
  );
}
