/**
 * Take Payment at the stylist's own home visit (Release 4), for a stylist who can't open Quick Sale: only that visit's
 * sale, then back to the day. The owner's switch allows it, and the database checks whose visit it is.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { NoAccess } from '@/features/auth/NoAccess';
import { useWorkspace } from '@/features/auth/session';
import { SaleScreen } from '@/features/sale/SaleScreen';
import { can } from '@/lib/permissions';

import { useHomeSettings } from './api';

export function HomePayScreen() {
  const router = useRouter();
  const { role, rules } = useWorkspace();
  const settings = useHomeSettings();
  const { appointment } = useLocalSearchParams<{ appointment?: string }>();
  // The address loses the visit once it is paid; the page stays until the receipt is closed.
  const [opened] = useState(Boolean(appointment));
  const allowed = can(role, 'sell', rules) || (role === 'staff' && settings.staffHomePay);
  if (!allowed || !opened) return <NoAccess />;
  return <SaleScreen visitOnly onFinished={() => router.replace('/home-visits')} />;
}
