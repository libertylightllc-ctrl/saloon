/** Pets Due (Release 6B): who to remind that it is time to come back. The owner sees every branch, or one of them. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useBranches } from '@/features/branches/api';
import { whatsAppUrl } from '@/features/queue/bookingMessage';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Chip, EmptyState, FormError, HeaderBand, QueryState, Screen, Text } from '@/ui';

import { rebookMessage, useMarkReminded, usePetsDue, type DueParent } from './rebookApi';

export function PetsDueScreen() {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const branches = (useBranches(business.id).data ?? []).filter((b) => b.mode === 'pets');
  const filters = role === 'owner' && branches.length > 1;
  // Null: every branch.
  const [picked, setPicked] = useState<string | null>(null);
  const all = filters && picked === null;
  const branchId = (filters ? picked : null) ?? branch.id;
  const due = usePetsDue(business.id, branchId, all, branch.receipt_language);
  const mark = useMarkReminded(business.id);
  // Reminded just now: gone from the list, kept in sight here so a wrong tap can be taken back.
  const [done, setDone] = useState<DueParent[]>([]);
  const waiting = (rows: DueParent[]) => rows.filter((r) => !done.some((d) => d.customer_id === r.customer_id));

  const reminded = (row: DueParent) => {
    setDone((d) => [row, ...d]);
    mark.mutate({ branchId, customerId: row.customer_id, all }, { onError: () => setDone((d) => d.filter((x) => x !== row)) });
  };
  const undo = (row: DueParent) =>
    mark.mutate({ branchId, customerId: row.customer_id, all, undo: true }, { onSuccess: () => setDone((d) => d.filter((x) => x !== row)) });

  return (
    <Screen
      refreshing={due.isRefetching}
      onRefresh={() => void due.refetch()}
      header={<HeaderBand title={t('pets.rebook.title')} subtitle={filters ? undefined : branch.name} onBack />}
    >
      <View style={styles.stack}>
        <Text color="textSecondary">{t('pets.rebook.hint')}</Text>
        {filters ? (
          <View style={styles.wrap}>
            <Chip label={t('pets.rebook.allBranches')} selected={picked === null} onPress={() => { setPicked(null); setDone([]); }} testID="due-branch-all" />
            {branches.map((b) => (
              <Chip key={b.id} label={b.name} selected={picked === b.id} onPress={() => { setPicked(b.id); setDone([]); }} testID={`due-branch-${b.name}`} />
            ))}
          </View>
        ) : null}
        <FormError error={mark.error} />
        {done.map((row) => (
          <Card key={row.customer_id} variant="tinted" style={styles.done} testID={`pets-reminded-${row.customer_name}`}>
            <Text color="textOnTint" style={styles.flex}>{t('pets.rebook.done', { name: row.customer_name })}</Text>
            <Button label={t('pets.rebook.undo')} size="sm" variant="ghost" onPress={() => undo(row)} testID="pets-due-undo" />
          </Card>
        ))}
        <QueryState query={due} isEmpty={(rows) => waiting(rows).length === 0} empty={<EmptyState illustration="no-results" icon="paw" message={t('pets.rebook.none')} hint={t('emptyHint.petsDue')} />}>
          {(rows) => (
            <View style={styles.stack}>
              {waiting(rows).map((row) => (
                <DueCard key={row.customer_id} row={row} showBranch={all} onReminded={() => reminded(row)} />
              ))}
            </View>
          )}
        </QueryState>
      </View>
    </Screen>
  );
}

function DueCard({ row, showBranch, onReminded }: { row: DueParent; showBranch: boolean; onReminded: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const to = waNumber(row.phone, dialCodeOf(business.country_code));
  return (
    <Card variant="outlined" style={styles.card} testID={`pets-due-${row.customer_name}`}>
      <Text variant="h4">{row.customer_name}</Text>
      {row.pets.map((p) => (
        <View key={p.id}>
          <Text variant="bodyStrong">{p.name}</Text>
          <Text variant="small" color="textSecondary">
            {[t('pets.rebook.last', { date: dates.day(p.last_on, 'd MMM yyyy') }), t('pets.rebook.due', { date: dates.day(p.due_on, 'd MMM') }), showBranch ? p.branch_name : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
      ))}
      <Button
        label={t('pets.due.send')}
        icon="messageCircle"
        size="md"
        disabled={!to}
        onPress={() => {
          void Linking.openURL(whatsAppUrl(to, rebookMessage(row, business.name, branch.receipt_language)));
          onReminded();
        }}
        testID={`pets-due-send-${row.customer_name}`}
      />
      {to || row.phone_hidden ? null : (
        <Text variant="small" color="textSecondary">
          {t('bookingMessage.noPhone')}
        </Text>
      )}
      <View style={styles.wrap}>
        <Button label={t('pets.rebook.mark')} icon="check" size="sm" variant="outline" onPress={onReminded} testID={`pets-due-mark-${row.customer_name}`} />
        <Button label={t('customers.book')} icon="calendarPlus" size="sm" variant="outline" onPress={() => router.push({ pathname: '/appointment/new', params: { kind: 'booking', customer: row.customer_id, customerName: row.customer_name } })} testID="pets-due-book" />
        <Button label={t('pets.rebook.open')} size="sm" variant="ghost" onPress={() => router.push(`/customers/${row.customer_id}`)} testID="pets-due-open" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  card: { gap: spacing.md, alignItems: 'stretch' },
  done: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
});
