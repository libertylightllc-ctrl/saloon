import { useRouter } from 'expo-router';

import { useWorkspace } from '@/features/auth/session';
import { useHomeSettings } from '@/features/home/api';
import { can } from '@/lib/permissions';

import { takesPayment } from './actions';
import type { Appointment } from './api';

/** Whether this login takes a visit's payment, and the page it does it on. */
export function useTakesPayment() {
  const router = useRouter();
  const { role, rules, employeeId } = useWorkspace();
  const { staffHomePay } = useHomeSettings();
  const sells = can(role, 'sell', rules);
  return {
    can: (item: Appointment) =>
      takesPayment(item, {
        sells,
        staff: role === 'staff',
        myEmployeeId: employeeId,
        staffHomePay,
      }),
    open: (id: string) =>
      router.push({ pathname: sells ? '/sale' : '/home-visits/pay', params: { appointment: id } }),
  };
}
