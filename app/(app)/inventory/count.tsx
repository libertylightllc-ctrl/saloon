import { useTranslation } from 'react-i18next';

import { Allowed } from '@/features/auth/Allowed';
import { CountScreen } from '@/features/inventory/CountScreen';
import { NeedsPlan } from '@/features/plan/PlanLock';

export default function CountRoute() {
  const { t } = useTranslation();
  return (
    <Allowed cap="countStock">
      <NeedsPlan feature="stock" title={t('inventory.count')}>
        <CountScreen />
      </NeedsPlan>
    </Allowed>
  );
}
