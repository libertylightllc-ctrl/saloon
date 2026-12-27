import { useTranslation } from 'react-i18next';

import { GroupBookingScreen } from '@/features/groups/GroupBookingScreen';
import { NeedsPlan } from '@/features/plan/PlanLock';

export default function GroupBookingRoute() {
  const { t } = useTranslation();
  return (
    <NeedsPlan feature="group_bookings" title={t('groups.title')}>
      <GroupBookingScreen />
    </NeedsPlan>
  );
}
