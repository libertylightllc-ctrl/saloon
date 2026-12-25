/** Whose the tip of a sale is. Of a shared pet service (Release 6B): Change Tip for a manager or the owner. Of nobody: the owner gives it to someone, and can move it until it is paid out. */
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

import { NameTipSheet } from './NameTipSheet';
import { saleTitle } from './saleNumber';
import { canChangeTip, movableTip, tipChange, tipOfSale, unnamedTip, type TipSale } from './tipPeople';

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

type TippedSale = TipSale & { id: string; branch_id: string; receipt_no: string | null; number: number; business_date: string; employee_id: string | null };

export function SaleTip({ sale }: { sale: TippedSale }) {
  const { t } = useTranslation();
  const { role } = useWorkspace();
  const [open, setOpen] = useState(false);
  const { people } = tipOfSale(sale);
  const nobody = unnamedTip(sale);
  if (nobody > 0) {
    return (
      <View style={styles.stack}>
        <Text testID="sale-tip-unnamed">{`${t('closing.unnamed.title')}: ${formatMoney(nobody)}`}</Text>
        {role === 'owner' ? <Button label={t('closing.unnamed.choose')} icon="users" size="sm" variant="outline" onPress={() => setOpen(true)} testID="sale-name-tip" /> : null}
        <NameTipSheet
          tip={open ? { saleId: sale.id, title: saleTitle(sale, t), day: sale.business_date, amount: nobody, suggestedId: sale.employee_id ?? sale.sale_lines.find((l) => l.employee_id)?.employee_id ?? null } : null}
          onClose={() => setOpen(false)}
        />
      </View>
    );
  }
  if (!people.length) return null;
  const shared = canChangeTip(sale, role);
  const given = role === 'owner' && !shared ? movableTip(sale) : 0;
  return (
    <View style={styles.stack}>
      <Text testID="sale-tip-people">{t('pets.tip.goesTo', { who: people.map((p) => `${p.name} ${formatMoney(p.amount)}`).join(' · ') })}</Text>
      {shared || given > 0 ? <Button label={t('pets.tip.change')} icon="users" size="sm" variant="outline" onPress={() => setOpen(true)} testID="sale-change-tip" /> : null}
      {given > 0 ? (
        <NameTipSheet
          tip={open ? { saleId: sale.id, title: saleTitle(sale, t), day: sale.business_date, amount: given, suggestedId: null, current: { id: sale.tip_employee_id!, name: people[0]!.name } } : null}
          onClose={() => setOpen(false)}
        />
      ) : (
        <BottomSheet open={open} onClose={() => setOpen(false)} title={t('pets.tip.change')}>
          {open ? <Form sale={sale} onClose={() => setOpen(false)} /> : null}
        </BottomSheet>
      )}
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
