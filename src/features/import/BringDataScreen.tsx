/** More → Bring Your Data (Release 5): three ways in, what is half done, the files with the team, and past imports. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, HeaderBand, ListRow, QueryState, Screen, SectionHeader, StatusPill, Text, useToast } from '@/ui';

import { useFinishImport, useImportRequests, useImports, type Import } from './api';
import { BALANCE_KINDS, isBalance } from './balanceColumns';
import { canPickContacts } from './device';
import { Bar, BigChoice } from './parts';
import { RequestSheet } from './RequestSheet';
import { REQUEST_TONE } from './requestTone';

const IMPORT_TONE = { running: 'warning', done: 'success', undone: 'neutral' } as const;

const ICONS = { stock: 'package', gift_cards: 'creditCard', packages: 'boxes' } as const;

export function BringDataScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const imports = useImports();
  const requests = useImportRequests();
  const locked = useLocked();
  const [open, setOpen] = useState<string | null>(null);
  const running = imports.data?.find((i) => i.status === 'running');
  const request = requests.data?.find((r) => r.id === open);
  const refresh = () => {
    void imports.refetch();
    void requests.refetch();
  };
  return (
    <Screen refreshing={imports.isRefetching} onRefresh={refresh} header={<HeaderBand title={t('bring.title')} subtitle={branch.name} onBack />}>
      <View style={styles.body}>
        <Text color="textSecondary">{t('bring.intro')}</Text>
        {running ? <Running running={running} /> : null}
        <View style={styles.list}>
          <BigChoice icon="fileText" title={t('bring.self.title')} body={t('bring.self.body')} onPress={() => router.push('/settings/bring-data/import')} testID="bring-self" />
          <BigChoice icon="sparkles" title={t('bring.team.title')} body={t('bring.team.body')} onPress={() => router.push('/settings/bring-data/team')} testID="bring-team" />
          <BigChoice
            icon="contact"
            title={t('bring.contacts.title')}
            body={t(canPickContacts() ? 'bring.contacts.body' : 'bring.contacts.bodyFile')}
            onPress={() => router.push({ pathname: '/settings/bring-data/import', params: { source: 'contacts' } })}
            testID="bring-contacts"
          />
        </View>
        <View style={styles.list}>
          <SectionHeader title={t('bring.balances.title')} />
          <Text color="textSecondary">{t('bring.balances.body')}</Text>
          {BALANCE_KINDS.map((kind) => (
            <BigChoice
              key={kind}
              icon={ICONS[kind]}
              title={t(`bring.kind.${kind}`)}
              body={t(`bring.balances.${kind}`)}
              badge={locked(kind) ? t('plan.locked.title') : undefined}
              onPress={() => router.push({ pathname: '/settings/bring-data/import', params: { kind } })}
              testID={`bring-${kind}`}
            />
          ))}
        </View>
        {requests.data?.length ? (
          <View style={styles.list} testID="bring-files">
            <SectionHeader title={t('bring.team.files')} />
            {requests.data.map((r) => (
              <ListRow
                key={r.id}
                title={r.about === 'other' ? t('bring.team.other') : t(`bring.kind.${r.about}`)}
                meta={[t('bring.team.sentOn', { when: dates.when(r.created_at, business.timezone) }), ...(r.answer ? [r.answer] : [])]}
                badges={<StatusPill tone={REQUEST_TONE[r.status]} label={t(`bring.team.status.${r.status}`)} />}
                chevron
                onPress={() => setOpen(r.id)}
                testID={`bring-file-${r.status}`}
              />
            ))}
          </View>
        ) : null}
        <FormError error={requests.error} />
        <View style={styles.list}>
          <SectionHeader title={t('bring.past.title')} />
          <QueryState query={imports} isEmpty={(rows) => !rows.some((i) => i.status !== 'running')} empty={t('bring.past.none')}>
            {(rows) => (
              <View style={styles.list}>
                {rows
                  .filter((i) => i.status !== 'running')
                  .map((i) => (
                    <ListRow
                      key={i.id}
                      title={t(`bring.kind.${i.kind}`)}
                      meta={[[t(`bring.source.${i.source}`), dates.when(i.finished_at ?? i.created_at, business.timezone)].join(' · '), ...(i.request_id ? [t('bring.past.byTeam')] : [])]}
                      badges={<StatusPill tone={IMPORT_TONE[i.status]} label={t(`bring.status.${i.status}`)} />}
                      chevron
                      onPress={() => router.push({ pathname: '/settings/bring-data/[id]', params: { id: i.id } })}
                      testID={`bring-import-${i.kind}`}
                    />
                  ))}
              </View>
            )}
          </QueryState>
        </View>
      </View>
      <RequestSheet request={request} onClose={() => setOpen(null)} />
    </Screen>
  );
}

/** An import that stopped half way: its file again, or finish with what came in. The team's own is only shown. */
function Running({ running }: { running: Import }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const finish = useFinishImport();
  return (
    <Card variant="tinted" style={styles.running} testID="bring-running">
      <Text variant="h4">{t('bring.running.title')}</Text>
      <Text>{running.request_id ? t('bring.running.team') : t('bring.running.body', { row: running.last_row, total: running.rows_total })}</Text>
      <Bar done={running.last_row} total={running.rows_total} label={t('bring.run.line', { done: running.last_row, total: running.rows_total })} />
      {running.request_id ? null : (
        <>
          <Button label={t('bring.running.carryOn')} onPress={() => router.push({ pathname: '/settings/bring-data/import', params: running.source === 'contacts' ? { source: 'contacts' } : isBalance(running.kind) ? { kind: running.kind } : {} })} testID="bring-carry-on" />
          <Button label={t('bring.running.finish')} variant="secondary" loading={finish.isPending} onPress={() => finish.mutate(running.id, { onSuccess: () => toast(t('bring.running.finished')) })} testID="bring-finish" />
        </>
      )}
      <FormError error={finish.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  list: { gap: spacing.md },
  running: { gap: spacing.md },
});
