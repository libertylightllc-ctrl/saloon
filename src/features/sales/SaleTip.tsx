/** Whose the tip of a shared pet service is (Release 6B), and Change Tip for a manager or the owner. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { halfTip, tipPartOk, type TipChoice } from '@/features/sale/pairLines';
import { TipFor } from '@/features/sale/TipFor';
import { formatMoney } from '@/lib/money';
import { asJson, supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, useToast } from '@/ui';

import { canChangeTip, tipChange, tipOfSale, type TipSale } from './tipPeople';

function useSetSaleTip(branchId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { sale_id: string } & ReturnType<typeof tipChange>) => {
      const { error } = await supabase.rpc('set_sale_tip', { p: asJson(input) });
      if (error) throw error;
    },
    onSettled: (_data, _error, input) => {
      for (const queryKey of [keys.sale(input.sale_id), keys.closing(branchId), ['payroll'], ['reports', branchId]]) void client.invalidateQueries({ queryKey });
    },
  });
}

export function SaleTip({ sale }: { sale: TipSale & { id: string; branch_id: string } }) {
  const { t } = useTranslation();
  const { role } = useWorkspace();
  const [open, setOpen] = useState(false);
  const { people } = tipOfSale(sale);
  if (!people.length) return null;
  return (
    <View style={styles.stack}>
      <Text testID="sale-tip-people">{t('pets.tip.goesTo', { who: people.map((p) => `${p.name} ${formatMoney(p.amount)}`).join(' · ') })}</Text>
      {canChangeTip(sale, role) ? <Button label={t('pets.tip.change')} icon="users" size="sm" variant="outline" onPress={() => setOpen(true)} testID="sale-change-tip" /> : null}
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t('pets.tip.change')}>
        {open ? <Form sale={sale} onClose={() => setOpen(false)} /> : null}
      </BottomSheet>
    </View>
  );
}

function Form({ sale, onClose }: { sale: TipSale & { id: string; branch_id: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { pairs, names, choice: now } = tipOfSale(sale);
  const [choice, setChoice] = useState<TipChoice>(now!);
  const save = useSetSaleTip(sale.branch_id);
  const ok = tipPartOk(choice, sale.tip_minor);
  return (
    <View style={styles.form} testID="change-tip">
      <Text variant="h4">{`${t('sale.tip')}: ${formatMoney(sale.tip_minor)}`}</Text>
      <TipFor tip={sale.tip_minor} pairs={pairs} choice={choice} nameOf={(id) => names.get(id) ?? '…'} onChange={setChoice} />
      <Text variant="small" color="textSecondary">
        {t('pets.tip.changeHint')}
      </Text>
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        loading={save.isPending}
        disabled={!ok}
        onPress={() =>
          save.mutate(
            { sale_id: sale.id, ...tipChange(choice, pairs, sale.tip_minor, halfTip(sale.tip_minor)) },
            {
              onSuccess: () => {
                toast(t('pets.tip.changed'));
                onClose();
              },
            },
          )
        }
        testID="change-tip-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.sm, alignItems: 'flex-start' }, form: { gap: spacing.lg } });
