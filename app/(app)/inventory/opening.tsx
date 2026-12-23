import { useTranslation } from 'react-i18next';

import { Allowed } from '@/features/auth/Allowed';
import { OpeningStockScreen } from '@/features/inventory/OpeningStockScreen';
import { NeedsPlan } from '@/features/plan/PlanLock';

export default function OpeningStockRoute() {
  const { t } = useTranslation();
  return (
    <Allowed cap="manageInventory">
      <NeedsPlan feature="stock" title={t('inventory.opening.title')}>
        <OpeningStockScreen />
      </NeedsPlan>
    </Allowed>
  );
}
