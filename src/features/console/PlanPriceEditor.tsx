import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { PlanKey } from '@/features/plan/api';
import { PLAN_LENGTHS, type PlanLength } from '@/features/plan/offersApi';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, Text, TextField, useToast } from '@/ui';

import { filledFrom3, useSetPlanPrice, type LengthPrices, type PriceList } from './plansApi';

type Draft = Record<PlanLength, { branch_minor: number | null; person_minor: number | null }>;

/** One plan's prices in US dollars for 3, 6 and 12 months; `person`: the plan also charges for more people. */
export function PlanPriceEditor({
  list,
  plan,
  lengths,
  person,
  onDone,
}: {
  list: PriceList;
  plan: PlanKey;
  lengths: LengthPrices;
  person: boolean;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useSetPlanPrice();
  const [draft, setDraft] = useState<Draft>(lengths);
  const [reason, setReason] = useState('');
  const put = (m: PlanLength, part: Partial<Draft[PlanLength]>) =>
    setDraft((d) => ({ ...d, [m]: { ...d[m], ...part } }));
  const ready = PLAN_LENGTHS.every(
    (m) => (draft[m].branch_minor ?? 0) >= 100 && draft[m].person_minor !== null,
  );
  const three = draft[3];
  return (
    <View style={styles.box} testID={`plan-price-form-${list}-${plan}`}>
      {PLAN_LENGTHS.map((m) => (
        <View key={m} style={styles.length}>
          <Text variant="small" color="textSecondary">
            {t(`plan.length.${m}`)}
          </Text>
          <View style={styles.pair}>
            <View style={styles.flex}>
              <MoneyInput
                label={t('console.plansCard.branch')}
                value={draft[m].branch_minor}
                onChange={(v) => put(m, { branch_minor: v })}
                currency="USD"
                testID={`plan-price-${m}-branch`}
              />
            </View>
            {person ? (
              <View style={styles.flex}>
                <MoneyInput
                  label={t('console.plansCard.person')}
                  value={draft[m].person_minor}
                  onChange={(v) => put(m, { person_minor: v })}
                  currency="USD"
                  testID={`plan-price-${m}-person`}
                />
              </View>
            ) : null}
          </View>
        </View>
      ))}
      <Button
        label={t('console.plansCard.fill')}
        variant="ghost"
        size="sm"
        disabled={three.branch_minor === null || three.person_minor === null}
        onPress={() =>
          setDraft(
            filledFrom3({ branch_minor: three.branch_minor!, person_minor: three.person_minor! }),
          )
        }
        testID="plan-price-fill"
      />
      <TextField
        label={t('console.prices.reason')}
        value={reason}
        onChangeText={setReason}
        maxLength={300}
        testID="plan-price-reason"
      />
      <FormError error={set.error} />
      <View style={styles.actions}>
        <Button
          label={t('common.save')}
          disabled={!ready || reason.trim().length < 3}
          loading={set.isPending}
          onPress={() =>
            set.mutate(
              { list, plan, lengths: draft as LengthPrices, reason },
              {
                onSuccess: () => {
                  toast(t('console.plansCard.saved'));
                  onDone();
                },
              },
            )
          }
          testID="plan-price-save"
        />
        <Button
          label={t('common.cancel')}
          variant="ghost"
          onPress={onDone}
          testID="plan-price-cancel"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md, paddingTop: spacing.sm },
  length: { gap: spacing.xs },
  pair: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 140 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
