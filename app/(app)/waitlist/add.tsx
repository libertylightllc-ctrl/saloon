import { useTranslation } from 'react-i18next';

import { NeedsPlan } from '@/features/plan/PlanLock';
import { AddToWaitlistScreen } from '@/features/waitlist/AddToWaitlistScreen';

export default function AddToWaitlistRoute() {
  const { t } = useTranslation();
  return (
    <NeedsPlan feature="waitlist" title={t('waitlist.addTitle')}>
      <AddToWaitlistScreen />
    </NeedsPlan>
  );
}
