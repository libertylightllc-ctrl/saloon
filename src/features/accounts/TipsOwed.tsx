/**
 * Accounting: the tips still owed to staff at the end of the month and how that is made up (owner's choice of 25 Dec
 * 2026). "Tips Collected" means the same as in Reports: the tips customers gave that month; here in all branches.
 */
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { BusinessDate } from '@/lib/dates';
import { formatMoney, type Minor } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { QueryState, Text } from '@/ui';

import { AmountRow } from './AmountRow';

const PARTS = ['before', 'collected', 'refunded', 'paid_out', 'other', 'owed', 'unnamed'] as const;
export type TipsAccount = Record<(typeof PARTS)[number], Minor>;

function useTipsAccount(businessId: string, from: BusinessDate, to: BusinessDate) {
  return useQuery({
    queryKey: ['accounts', businessId, 'tips', from, to],
    queryFn: async (): Promise<TipsAccount> => {
      const { data, error } = await supabase.rpc('tips_account', { p_business: businessId, p_from: from, p_to: to });
      if (error) throw error;
      const r = data as Record<string, unknown>;
      return Object.fromEntries(PARTS.map((k) => [k, Number(r[`${k}_minor`] ?? 0)])) as TipsAccount;
    },
  });
}

export function TipsOwed({ businessId, from, to }: { businessId: string; from: BusinessDate; to: BusinessDate }) {
  const { t } = useTranslation();
  const tips = useTipsAccount(businessId, from, to);
  return (
    <QueryState query={tips}>
      {(x) => (
        <View style={styles.stack} testID="tips-account">
          <AmountRow label={t('accounts.tips.owed')} note={t('common.allBranches')} value={x.owed} testID="tips-owed" />
          {x.before !== 0 ? <AmountRow label={t('accounts.tips.before')} value={x.before} indent testID="tips-before" /> : null}
          <AmountRow label={t('accounts.tips.collected')} value={x.collected} indent testID="tips-collected" />
          {x.refunded !== 0 ? <AmountRow label={t('accounts.tips.refunded')} value={-x.refunded} indent testID="tips-refunded" /> : null}
          <AmountRow label={t('accounts.tips.paidOut')} value={-x.paid_out} indent testID="tips-paid-out" />
          {x.other !== 0 ? <AmountRow label={t('accounts.tips.other')} value={x.other} indent /> : null}
          {x.unnamed > 0 ? (
            <Text variant="small" color="textSecondary" testID="tips-unnamed">
              {t('accounts.tips.unnamed', { amount: formatMoney(x.unnamed) })}
            </Text>
          ) : null}
        </View>
      )}
    </QueryState>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.sm } });
