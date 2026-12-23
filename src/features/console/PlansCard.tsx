import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PLAN_LENGTHS } from '@/features/plan/offersApi';
import { formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Button, Card, FormError, QueryState, StatusPill, Text, TextField, useToast } from '@/ui';

import { CheckCardPrices } from './CheckCardPrices';
import { LowerCountries } from './LowerCountries';
import { PlanPriceEditor } from './PlanPriceEditor';
import { lengthsOf, LISTS, usePlanLists, useSetNewPlans, type PlanLists } from './plansApi';

/**
 * Console → Settings → Plans (22 Dec 2026): the switch for Starter, Advanced and Team, their two price lists and the
 * old price of salons that already pay, and the lower-price countries. New prices apply to new periods only.
 */
export function PlansCard() {
  const { t } = useTranslation();
  const lists = usePlanLists();
  return (
    <Card variant="outlined" style={styles.card} testID="console-plans">
      <QueryState query={lists}>
        {(l) => (
          <View style={styles.card}>
            <View style={styles.head}>
              <Text variant="h4" style={styles.flex}>
                {t('console.plansCard.title')}
              </Text>
              <StatusPill
                tone={l.on ? 'success' : 'neutral'}
                label={t(l.on ? 'console.plansCard.on' : 'console.plansCard.off')}
              />
            </View>
            <PlansSwitch lists={l} />
            <CheckCardPrices lists={l} />
            <Prices lists={l} />
            <LowerCountries countries={l.countries} />
          </View>
        )}
      </QueryState>
    </Card>
  );
}

function PlansSwitch({ lists }: { lists: PlanLists }) {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useSetNewPlans();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const next = !lists.on;
  return (
    <View style={styles.block}>
      <Text color="textSecondary">
        {t(lists.on ? 'console.plansCard.onBody' : 'console.plansCard.offBody', {
          count: lists.would_keep_old_price,
        })}
      </Text>
      {open ? (
        <>
          <TextField
            label={t('console.prices.reason')}
            value={reason}
            onChangeText={setReason}
            maxLength={300}
            testID="plans-switch-reason"
          />
          <FormError error={set.error} />
          <View style={styles.actions}>
            <Button
              label={t(next ? 'console.plansCard.turnOn' : 'console.plansCard.turnOff')}
              variant={next ? 'primary' : 'danger'}
              disabled={reason.trim().length < 3}
              loading={set.isPending}
              onPress={() =>
                set.mutate(
                  { on: next, reason },
                  {
                    onSuccess: (r) => {
                      toast(
                        r.on
                          ? t('console.plansCard.turnedOn', { count: r.kept_old_price })
                          : t('console.plansCard.turnedOff'),
                      );
                      setOpen(false);
                      setReason('');
                    },
                  },
                )
              }
              testID="plans-switch-confirm"
            />
            <Button
              label={t('common.cancel')}
              variant="ghost"
              onPress={() => setOpen(false)}
              testID="plans-switch-cancel"
            />
          </View>
        </>
      ) : (
        <View style={styles.actions}>
          <Button
            label={t(next ? 'console.plansCard.turnOn' : 'console.plansCard.turnOff')}
            variant="outline"
            size="md"
            onPress={() => setOpen(true)}
            testID="plans-switch"
          />
        </View>
      )}
    </View>
  );
}

function Prices({ lists }: { lists: PlanLists }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const usd = (minor: number) => formatMoney(minor, 'USD');
  return (
    <>
      {LISTS.map(({ list, plans }) => (
        <View key={list} style={styles.block}>
          <Text variant="bodyStrong">{t(`console.plansCard.lists.${list}`)}</Text>
          {plans.map((plan) => {
            const lengths = lengthsOf(lists, list, plan);
            if (!lengths) return null;
            const key = `${list}-${plan}`;
            // Starter and Advanced stop at 5 people; Team and the old price charge for more.
            const person = plan === 'team' || plan === 'existing';
            return (
              <View
                key={plan}
                style={[styles.row, { borderColor: theme.colors.border }]}
                testID={`plan-price-${key}`}
              >
                <View style={styles.head}>
                  <View style={styles.flex}>
                    <Text variant="bodyStrong">
                      {t(plan === 'existing' ? 'console.plansCard.existing' : `plan.names.${plan}`)}
                    </Text>
                    {PLAN_LENGTHS.map((m) => (
                      <Text key={m} variant="small" tabular>
                        {t(person ? 'console.plansCard.linePerson' : 'console.plansCard.line', {
                          length: t(`plan.length.${m}`),
                          branch: usd(lengths[m].branch_minor),
                          person: usd(lengths[m].person_minor),
                        })}
                      </Text>
                    ))}
                  </View>
                  {editing ? null : (
                    <Button
                      label={t('common.edit')}
                      variant="ghost"
                      size="sm"
                      onPress={() => setEditing(key)}
                      testID={`plan-price-edit-${key}`}
                    />
                  )}
                </View>
                {editing === key ? (
                  <PlanPriceEditor
                    list={list}
                    plan={plan}
                    lengths={lengths}
                    person={person}
                    onDone={() => setEditing(null)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
      <Text variant="small" color="textSecondary">
        {t('console.plansCard.newOnly')}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  block: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  flex: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
