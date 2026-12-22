import { useTranslation } from 'react-i18next';

import { Allowed } from '@/features/auth/Allowed';
import { BillFormScreen } from '@/features/moneyout/BillFormScreen';
import { NeedsPlan } from '@/features/plan/PlanLock';

export default function NewBill() {
  const { t } = useTranslation();
  return (
    <Allowed cap="addPurchase">
      <NeedsPlan feature="stock" title={t('purchases.newBill')}>
        <BillFormScreen />
      </NeedsPlan>
    </Allowed>
  );
}
