/** Give a tip without a name to someone (the owner), or move it until it is paid out: the people of the branch, who did the most on the sale first. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney, type Minor } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, FormError, QueryState, Text, useToast } from '@/ui';

import { useNameTip, useTipPeople, type TipPerson } from './nameTip';

export interface TipToName {
  saleId: string;
  /** The receipt, as the sale's page names it. */
  title: string;
  day: string;
  amount: Minor;
  suggestedId: string | null;
  /** The owner gave it to them before; now it goes to someone else. */
  current?: { id: string; name: string };
}

export function NameTipSheet({ tip, onClose }: { tip: TipToName | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const people = useTipPeople(branch.id, tip !== null);
  return (
    <BottomSheet open={tip !== null} onClose={onClose} title={t('pets.tip.for')}>
      {tip ? <QueryState query={people}>{(list) => <Form key={tip.saleId} tip={tip} people={list} onClose={onClose} />}</QueryState> : null}
    </BottomSheet>
  );
}

function Form({ tip, people, onClose }: { tip: TipToName; people: TipPerson[]; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const save = useNameTip(business.id, branch.id);
  const suggested = people.find((p) => p.id === tip.suggestedId);
  const [chosen, setChosen] = useState<string | null>(suggested?.id ?? null);
  const who = people.find((p) => p.id === chosen);
  const amount = formatMoney(tip.amount);
  return (
    <View style={styles.stack} testID="name-tip">
      <Text variant="bodyStrong">{`${tip.title} · ${dates.day(tip.day, 'EEE d MMM')} · ${amount}`}</Text>
      {tip.current ? <Text testID="name-tip-now">{t('pets.tip.goesTo', { who: tip.current.name })}</Text> : null}
      {suggested ? <Text color="textSecondary">{t('closing.unnamed.suggested', { name: suggested.full_name })}</Text> : null}
      <View style={styles.wrap}>
        {people.filter((p) => p.id !== tip.current?.id).sort((a, b) => Number(b.id === suggested?.id) - Number(a.id === suggested?.id)).map((p) => (
          <Chip key={p.id} label={p.full_name} selected={p.id === chosen} onPress={() => setChosen(p.id)} testID={`name-tip-${p.full_name}`} />
        ))}
      </View>
      <Text variant="small" color="textSecondary">
        {t('closing.unnamed.note')}
      </Text>
      <FormError error={save.error} />
      <Button
        label={who ? t('closing.unnamed.give', { amount, name: who.full_name }) : t('closing.unnamed.choose')}
        disabled={!who}
        loading={save.isPending}
        onPress={() =>
          who &&
          save.mutate(
            { saleId: tip.saleId, employeeId: who.id },
            {
              onSuccess: () => {
                toast(t('closing.unnamed.done', { name: who.full_name }));
                onClose();
              },
            },
          )
        }
        testID="name-tip-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
