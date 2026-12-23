import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useImportLists } from '@/features/import/api';
import { ImportSteps, useStepButtons } from '@/features/import/ImportSteps';
import { Counts, useCountLabels } from '@/features/import/parts';
import type { ImportLists } from '@/features/import/plan';
import { REQUEST_TONE } from '@/features/import/requestTone';
import { useImportFlow } from '@/features/import/useImportFlow';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, SectionHeader, StatusPill, Text, TextField, useToast } from '@/ui';

import { useCloseRequest, useOpenFile, useTeamRequests, type TeamRequest } from './importsApi';

/** The files that wait, the one being imported, and those closed in the last 30 days. */
export function ImportsTab() {
  const { t } = useTranslation();
  const requests = useTeamRequests();
  const [file, setFile] = useState<{ request: TeamRequest; bytes: Uint8Array } | null>(null);
  if (file) return <Importing request={file.request} bytes={file.bytes} onClose={() => setFile(null)} />;
  return (
    <View style={styles.body}>
      <Text color="textSecondary">{t('console.imports.hint')}</Text>
      <QueryState query={requests}>
        {(all) => {
          const open = all.filter((r) => r.closed_at === null);
          const closed = all.filter((r) => r.closed_at !== null);
          return (
            <View style={styles.body}>
              {open.length ? open.map((r) => <Waiting key={r.id} request={r} onOpen={(bytes) => setFile({ request: r, bytes })} />) : <Text color="textSecondary">{t('console.imports.none')}</Text>}
              {closed.length ? <SectionHeader title={t('console.imports.closed')} /> : null}
              {closed.map((r) => (
                <Request key={r.id} request={r} />
              ))}
            </View>
          );
        }}
      </QueryState>
    </View>
  );
}

function Request({ request: r, children }: { request: TeamRequest; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const dates = useDates();
  const labels = useCountLabels();
  return (
    <Card variant="outlined" style={styles.card} testID={`console-import-${r.code}`}>
      <View style={styles.row}>
        <Text variant="h4" style={styles.flex}>
          {r.salon}
        </Text>
        <StatusPill tone={REQUEST_TONE[r.status]} label={t(`bring.team.status.${r.status}`)} />
      </View>
      <Text>{[r.about === 'other' ? t('bring.team.other') : t(`bring.kind.${r.about}`), t(`bring.source.${r.source}`)].join(' · ')}</Text>
      <Text variant="small" color="textSecondary">
        {[t('console.imports.sent', { when: dates.when(r.created_at, DEFAULT_TIMEZONE) }), t('console.imports.opened', { n: r.opened }), ...(r.closed_at ? [] : [t('console.imports.deletedBy', { date: dates.day(r.delete_after, 'd MMM yyyy') })])].join(' · ')}
      </Text>
      {r.note ? <Text>{r.note}</Text> : null}
      {r.imports.map((i) => (
        <View key={i.id} style={styles.card}>
          <Text variant="small">{`${t(`bring.kind.${i.kind}`)} · ${t(`bring.status.${i.status}`)}`}</Text>
          <Counts counts={i.counts} labels={labels} />
        </View>
      ))}
      {children}
    </Card>
  );
}

/** A file that waits: open it (recorded), then done, or back to the owner with a reason. */
function Waiting({ request, onOpen }: { request: TeamRequest; onOpen: (bytes: Uint8Array) => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const open = useOpenFile();
  const close = useCloseRequest();
  const [answer, setAnswer] = useState('');
  const [closing, setClosing] = useState<'done' | 'back' | null>(null);
  const told = { onSuccess: () => toast(t('console.imports.closedToast')) };
  const imported = request.imports.some((i) => i.status === 'done') && !request.imports.some((i) => i.status === 'running');
  return (
    <Request request={request}>
      {closing ? (
        <View style={styles.card}>
          <Text variant="small" color="textSecondary">
            {t(closing === 'done' ? 'console.imports.doneHint' : 'console.imports.giveBackHint')}
          </Text>
          {closing === 'back' ? <TextField label={t('console.imports.reason')} value={answer} onChangeText={setAnswer} maxLength={300} multiline testID="console-import-reason" /> : null}
          <FormError error={close.error} />
          <View style={styles.row}>
            <Button
              label={t(closing === 'done' ? 'console.imports.done' : 'console.imports.giveBack')}
              size="md"
              loading={close.isPending}
              disabled={closing === 'back' && !answer.trim()}
              onPress={() => close.mutate({ id: request.id, done: closing === 'done', answer: closing === 'back' ? answer : '' }, told)}
              testID="console-import-close-yes"
            />
            <Button label={t('common.cancel')} variant="ghost" size="md" onPress={() => setClosing(null)} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          <Button label={t('console.imports.open')} icon="eye" size="md" loading={open.isPending} onPress={() => open.mutate(request.id, { onSuccess: onOpen })} testID="console-import-open" />
          {imported ? <Button label={t('console.imports.done')} variant="secondary" size="md" onPress={() => setClosing('done')} testID="console-import-done" /> : null}
          {request.status === 'working' ? <Button label={t('console.imports.giveBack')} variant="ghost" size="md" onPress={() => setClosing('back')} testID="console-import-back" /> : null}
        </View>
      )}
      <FormError error={open.error} />
    </Request>
  );
}

/** The same steps as the owner's, for the owner's salon: its country, currency and lists. */
function Importing({ request, bytes, onClose }: { request: TeamRequest; bytes: Uint8Array; onClose: () => void }) {
  const lists = useImportLists({ branchId: request.branch_id, requestId: request.id });
  return <QueryState query={lists}>{(data) => <Steps request={request} bytes={bytes} lists={data} onClose={onClose} />}</QueryState>;
}

function Steps({ request, bytes, lists, onClose }: { request: TeamRequest; bytes: Uint8Array; lists: ImportLists; onClose: () => void }) {
  const { t } = useTranslation();
  const flow = useImportFlow(
    { branchId: request.branch_id, requestId: request.id },
    lists,
    request.imports.some((i) => i.status === 'running') ? {} : null,
    { source: request.source, kind: request.about === 'other' ? undefined : request.about, bytes },
  );
  const buttons = useStepButtons(flow, onClose);
  return (
    <View style={styles.body} testID="console-importing">
      <SectionHeader title={`${request.salon} · ${t(`bring.steps.${flow.step}`)}`} />
      <ImportSteps flow={flow} team />
      {buttons}
      {flow.step === 'run' && !flow.error ? null : <Button label={t('console.imports.closeFile')} variant="ghost" onPress={onClose} testID="console-import-close-file" />}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
