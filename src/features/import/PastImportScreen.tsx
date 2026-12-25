/** One import: what came in, Undo while it is open (7 days), and after it what was removed and what stayed, and why. */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, EmptyState, FormError, HeaderBand, ListRow, QueryState, Screen, SectionHeader, StatusPill, Text, useToast } from '@/ui';

import { useImports, useKept, useUndoImport, type Import } from './api';
import { isBalance } from './balanceColumns';
import { Counts, useCountLabels } from './parts';

const REMOVED = ['customers', 'services', 'service_categories', 'appointments', 'old_visits', 'stock', 'gift_cards', 'packages', 'value_minor'] as const;
type What = (typeof REMOVED)[number] | 'inventory_items' | 'customer_packages';

/** Whole days until Undo closes, at least 1 while it is open; 0 when it is closed. */
export const daysLeft = (until: string | null, now = Date.now()) => (until ? Math.max(0, Math.ceil((Date.parse(until) - now) / 86_400_000)) : 0);

export function PastImportScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { branch } = useWorkspace();
  const imports = useImports();
  const one = imports.data?.find((i) => i.id === id);
  return (
    <Screen refreshing={imports.isRefetching} onRefresh={() => void imports.refetch()} header={<HeaderBand title={one ? t(`bring.kind.${one.kind}`) : t('bring.title')} subtitle={branch.name} onBack />}>
      <QueryState query={imports} isEmpty={() => !one} empty={<EmptyState illustration="no-results" message={t('errors.not_found')} />}>
        {() => <Details one={one!} />}
      </QueryState>
    </Screen>
  );
}

function Details({ one }: { one: Import }) {
  const { t } = useTranslation();
  const dates = useDates();
  const router = useRouter();
  const toast = useToast();
  const { business } = useWorkspace();
  const labels = useCountLabels();
  const undo = useUndoImport();
  const kept = useKept(one.id, one.status === 'undone');
  const [asking, setAsking] = useState(false);
  const left = daysLeft(one.undo_until);
  return (
    <View style={styles.body}>
      <View style={styles.section}>
        <View style={styles.row}>
          <StatusPill tone={one.status === 'done' ? 'success' : one.status === 'running' ? 'warning' : 'neutral'} label={t(`bring.status.${one.status}`)} testID={`import-status-${one.status}`} />
        </View>
        <Text color="textSecondary">{[t(`bring.source.${one.source}`), dates.when(one.finished_at ?? one.created_at, business.timezone)].join(' · ')}</Text>
        {one.options.tax_checked ? <Text color="textSecondary" testID="import-tax-kept">{t('bring.about.kept')}</Text> : null}
        {one.request_id ? <Text color="textSecondary">{t('bring.past.byTeam')}</Text> : null}
      </View>
      <Counts counts={one.counts} labels={labels} testID="import-counts" />
      {one.status !== 'undone' ? (
        one.status === 'done' && left === 0 ? (
          <Text color="textSecondary">{t('bring.undo.closed', { date: dates.at(one.undo_until!, business.timezone, 'd MMM yyyy') })}</Text>
        ) : (
          <View style={styles.undo}>
            {one.status === 'done' ? <Text testID="import-days-left">{t('bring.undo.daysLeft', { n: left })}</Text> : null}
            <Button label={t('bring.undo.do')} icon="rotate" variant="outline" onPress={() => setAsking(true)} testID="import-undo" />
          </View>
        )
      ) : (
        <>
          {REMOVED.some((k) => (one.counts.undo?.[k] ?? 0) > 0) ? (
            <View style={styles.section}>
              <SectionHeader title={t('bring.undo.removed')} />
              <Counts counts={one.counts.undo ?? {}} labels={REMOVED.map((k) => [k, t(`bring.undo.what.${k}`)])} testID="import-removed" />
            </View>
          ) : null}
          <View style={styles.section} testID="import-kept">
            <SectionHeader title={t('bring.undo.kept')} />
            <QueryState query={kept} isEmpty={(rows) => rows.length === 0} empty={t('bring.undo.nothing')}>
              {(rows) => (
                <View style={styles.section}>
                  {rows.map((r) => (
                    <ListRow
                      key={`${r.kind}-${r.record_id}`}
                      title={r.name ?? t(`bring.undo.what.${r.kind as What}`)}
                      meta={[`${t(`bring.undo.what.${r.kind as What}`)} · ${t(`bring.undo.${r.reason}`)}`]}
                      chevron={r.kind === 'customers'}
                      onPress={r.kind === 'customers' ? () => router.push({ pathname: '/customers/[id]', params: { id: r.record_id } }) : undefined}
                    />
                  ))}
                </View>
              )}
            </QueryState>
          </View>
        </>
      )}
      <BottomSheet open={asking} onClose={() => setAsking(false)} title={t('bring.undo.ask')}>
        <Text>{t(isBalance(one.kind) ? 'bring.undo.hintBalances' : 'bring.undo.hint')}</Text>
        <FormError error={undo.error} />
        <Button
          label={t('bring.undo.do')}
          variant="danger"
          loading={undo.isPending}
          onPress={() =>
            undo.mutate(one.id, {
              onSuccess: () => {
                setAsking(false);
                toast(t('bring.undo.done'));
              },
            })
          }
          testID="import-undo-yes"
        />
        <Button label={t('common.cancel')} variant="ghost" onPress={() => setAsking(false)} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  undo: { gap: spacing.sm },
  row: { flexDirection: 'row' },
});
