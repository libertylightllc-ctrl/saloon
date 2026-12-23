import { useTranslation } from 'react-i18next';

import { Allowed } from '@/features/auth/Allowed';
import { ReceiveDeliveryScreen } from '@/features/deliveries/ReceiveDeliveryScreen';
import { NeedsPlan } from '@/features/plan/PlanLock';

export default function ReceiveDelivery() {
  const { t } = useTranslation();
  return (
    <Allowed cap="receiveDelivery">
      <NeedsPlan feature="stock" title={t('deliveries.receive')}>
        <ReceiveDeliveryScreen />
      </NeedsPlan>
    </Allowed>
  );
}
