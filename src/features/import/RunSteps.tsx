import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { shareCsv } from '@/lib/exportFile';
import { spacing } from '@/theme';
import { Button, FormError, SuccessCheck, Text } from '@/ui';

import { Bar, Counts, Note, useCountLabels, useReason } from './parts';
import { OutList } from './PreviewStep';
import type { ImportFlowState } from './useImportFlow';

/** The rows on their way, with how far it is. */
export function RunStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const total = flow.table?.rows.length ?? 0;
  const done = Math.min(flow.progress?.row ?? 0, total);
  const label = t('bring.run.line', { done, total });
  return (
    <View style={styles.body}>
      <Text variant="h2" tabular testID="import-progress">
        {label}
      </Text>
      <Bar done={done} total={total} label={label} />
      {flow.error ? (
        <>
          <Note testID="import-stopped">{t('bring.run.stopped')}</Note>
          <FormError error={flow.error} />
          <Button label={t('common.retry')} icon="rotate" onPress={() => void flow.retry()} testID="import-retry" />
        </>
      ) : flow.progress?.waiting ? (
        <Note icon="wifi" testID="import-waiting">
          {t('bring.run.waiting')}
        </Note>
      ) : null}
      <Text color="textSecondary">{t('bring.run.keep')}</Text>
    </View>
  );
}

/** What came in, what stayed out and why, and that it can be undone. */
export function DoneStep({ flow, team }: { flow: ImportFlowState; team?: boolean }) {
  const { t } = useTranslation();
  const labels = useCountLabels();
  const reason = useReason();
  const { counts, out, rooms } = flow.outcome!;
  const download = () => {
    const table = flow.table!;
    const rows = out.map((o) => [String(o.row.line), reason(o.reason, o.row), ...table.rows[o.row.row - 1]!]);
    return shareCsv(t('bring.done.file'), [[t('bring.done.lineHeading'), t('bring.done.whyHeading'), ...table.headings], ...rows], t('bring.done.download')).catch(flow.setError);
  };
  return (
    <View style={styles.body}>
      <View style={styles.check}>
        <SuccessCheck />
      </View>
      <Counts counts={counts} labels={labels} testID="import-counts" />
      {Number(counts.bookings_added ?? 0) > 0 ? <Text>{t('bring.done.bookings')}</Text> : null}
      {rooms > 0 ? <Note>{t('bring.done.rooms', { n: rooms })}</Note> : null}
      {out.length ? (
        <View style={styles.section}>
          <OutList out={out} />
          <Button label={t('bring.done.download')} icon="download" variant="secondary" size="md" onPress={() => void download()} testID="import-download-out" />
        </View>
      ) : null}
      <FormError error={flow.error} />
      {team ? null : <Text color="textSecondary">{t('bring.done.undoHint')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  check: { alignItems: 'center' },
});
