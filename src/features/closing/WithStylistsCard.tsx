/**
 * "With Aisha: AED 120" (Release 4): cash of home visits a stylist still holds, apart from the drawer. Cash Handed In
 * moves whole visits into today's drawer; what isn't handed in stays here the next day.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useHandInCash } from '@/features/home/api';
import { formatMoney, sum } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  BottomSheet,
  Button,
  Card,
  CheckRow,
  FormError,
  SectionHeader,
  Text,
  useToast,
} from '@/ui';

import type { CashWithStylist } from './api';

export function WithStylistsCard({
  people,
  canTake,
}: {
  people: CashWithStylist[];
  /** The people who count the cash, on the open day. */
  canTake: boolean;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const { role, employeeId } = useWorkspace();
  const [taking, setTaking] = useState<CashWithStylist | null>(null);
  return (
    <View style={styles.block} testID="with-stylists">
      <SectionHeader title={t('homeVisits.cash.title')} />
      <Card variant="outlined" style={styles.card}>
        <Text variant="small" color="textSecondary">
          {t('homeVisits.cash.hint')}
        </Text>
        {people.map((p) => {
          // Nobody takes in their own cash, except the owner (the database refuses it too).
          const own = role !== 'owner' && p.employee_id === employeeId;
          return (
            <View key={p.employee_id} style={styles.row} testID={`with-${p.full_name}`}>
              <View style={styles.flex}>
                <Text variant="bodyStrong">
                  {t('homeVisits.cash.with', {
                    name: p.full_name,
                    amount: formatMoney(p.amount_minor),
                  })}
                </Text>
                <Text variant="small" color="textSecondary">
                  {own
                    ? t('homeVisits.cash.own')
                    : t('homeVisits.cash.visitsSince', {
                        count: p.visits.length,
                        date: dates.day(p.since, 'd MMM'),
                      })}
                </Text>
              </View>
              {canTake && !own ? (
                <Button
                  label={t('homeVisits.cash.handedIn')}
                  size="sm"
                  variant="secondary"
                  onPress={() => setTaking(p)}
                  testID={`hand-in-${p.full_name}`}
                />
              ) : null}
            </View>
          );
        })}
      </Card>
      <BottomSheet
        open={taking !== null}
        onClose={() => setTaking(null)}
        title={t('homeVisits.cash.handedIn')}
      >
        {taking ? <HandInForm person={taking} onDone={() => setTaking(null)} /> : null}
      </BottomSheet>
    </View>
  );
}

function HandInForm({ person, onDone }: { person: CashWithStylist; onDone: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const hand = useHandInCash(branch.id, business.id);
  const [left, setLeft] = useState<string[]>([]);
  const taken = person.visits.filter((v) => !left.includes(v.id));
  const amount = sum(taken.map((v) => v.amount_minor));
  return (
    <>
      <Text color="textSecondary">{t('homeVisits.cash.countIt', { name: person.full_name })}</Text>
      {person.visits.map((v) => (
        <CheckRow
          key={v.id}
          label={`${dates.day(v.date, 'EEE d MMM')} · ${formatMoney(v.amount_minor)}`}
          value={!left.includes(v.id)}
          onChange={(on) => setLeft((l) => (on ? l.filter((x) => x !== v.id) : [...l, v.id]))}
          testID={`hand-in-visit-${v.amount_minor}`}
        />
      ))}
      <FormError error={hand.error} />
      <Button
        label={t('homeVisits.cash.handedInAmount', { amount: formatMoney(amount) })}
        disabled={taken.length === 0}
        loading={hand.isPending}
        onPress={() =>
          hand.mutate(
            taken.map((v) => v.id),
            {
              onSuccess: (r) => {
                toast(
                  t('homeVisits.cash.done', {
                    name: person.full_name,
                    amount: formatMoney(Number(r.amount_minor)),
                  }),
                );
                onDone();
              },
            },
          )
        }
        testID="hand-in-confirm"
      />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
});
