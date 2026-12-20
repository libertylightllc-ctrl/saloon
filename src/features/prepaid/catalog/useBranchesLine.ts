/**
 * Where a package or membership is sold, for its card: "All Branches" or the branches' names. A salon with one branch
 * has nothing to say about it (null).
 */
import { useTranslation } from 'react-i18next';

import { useBranches } from '@/features/branches/api';

import type { Branches } from '../api';

export function useBranchesLine(businessId: string) {
  const { t } = useTranslation();
  const branches = useBranches(businessId).data ?? [];
  const names = new Map(branches.map((b) => [b.id, b.name]));
  return (b: Branches): string | null =>
    branches.length < 2
      ? null
      : b.all_branches
        ? t('prepaid.common.allBranches')
        : b.branch_ids
            .map((id) => names.get(id) ?? '')
            .filter(Boolean)
            .join(', ');
}
