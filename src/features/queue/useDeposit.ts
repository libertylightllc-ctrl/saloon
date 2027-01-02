import { useState } from 'react';

import { useWorkspace } from '@/features/auth/session';
import type { Minor } from '@/lib/money';
import { can } from '@/lib/permissions';

import type { DepositMethod } from './DepositFields';

/**
 * The advance payment of a new booking, starting at the branch's usual amount. A stylist may not take one (the database
 * refuses it, also the usual amount), so for them it is not there at all (owner, 2 Jan 2027).
 */
export function useDeposit() {
  const { branch, role } = useWorkspace();
  const allowed = can(role, 'refundDeposit');
  const usual = Number((branch.settings as Record<string, unknown>).default_deposit_minor ?? 0) || null;
  const [value, setDeposit] = useState<Minor | null>(usual);
  const [method, setMethod] = useState<DepositMethod>('cash');
  const deposit = allowed ? value : null;
  return { takesDeposit: allowed, deposit, setDeposit, method, setMethod };
}
