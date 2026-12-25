import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Choice, Field } from '@/features/leave/parts';
import { shareCsv } from '@/lib/exportFile';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text } from '@/ui';

import { BALANCE_KINDS, BLANK_SHEETS, isBalance } from './balanceColumns';
import type { ImportKind } from './columns';
import { canChooseFile, canPickContacts, pickContacts, pickFile } from './device';
import { Note } from './parts';
import { toTable } from './readFile';
import type { ChooseProblem, ImportFlowState } from './useImportFlow';
import { contactRows } from './vcard';

const KINDS: ImportKind[] = ['customers', 'services', 'bookings'];

/** Where the file is from, the file, and what is in it. `given`: the team's copy of a salon's file is open already. */
export function ChooseStep({ flow, given }: { flow: ImportFlowState; given?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const contacts = flow.source === 'contacts';
  const kinds = [...KINDS, ...BALANCE_KINDS.filter((k) => flow.lists.balances?.[k])];
  // The sheet for what is being brought in; without one, the services' (Booksy has no list of them).
  const blank = flow.fixedKind ?? 'services';

  const choose = async () => {
    const file = await pickFile(contacts ? '.vcf,text/vcard,text/x-vcard' : '.csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').catch(() => null);
    if (file) await flow.read(file.bytes);
  };
  const people = async () => {
    try {
      const rows = contactRows(await pickContacts());
      if (rows.length < 2) return;
      await flow.read(new TextEncoder().encode(JSON.stringify(rows)), toTable('vcf', rows));
    } catch (e) {
      flow.setError(e);
    }
  };
  const words = (p: ChooseProblem) =>
    p === 'other_running' ? t('bring.running.other') : p === 'answers_gone' ? t('bring.running.answersGone') : p === 'not_contacts' ? t('bring.contacts.notContacts') : t(`bring.problem.${p}`);

  return (
    <View style={styles.body}>
      {flow.fixedKind ? <Note icon="fileText">{t(`bring.choose.needs.${flow.fixedKind}`)}</Note> : null}
      {contacts || given ? null : (
        <Field label={t('bring.choose.from')}>
          <Choice options={(['fresha', 'booksy', 'file'] as const).map((key) => ({ key, label: t(`bring.source.${key}`) }))} value={flow.source as 'file'} onChange={flow.setSource} testID="import-source" />
        </Field>
      )}
      {!given && !isBalance(flow.fixedKind) && (flow.source === 'fresha' || flow.source === 'booksy') ? (
        <Card variant="outlined" style={styles.guide}>
          <Text variant="small">{t(`bring.choose.${flow.source}`)}</Text>
          <Button label={t('bring.choose.guide')} icon="circleHelp" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/help/[id]', params: { id: flow.source === 'fresha' ? 'import-fresha' : 'import-booksy' } })} testID="import-guide" />
        </Card>
      ) : null}
      {contacts && canPickContacts() ? (
        <Button label={t('bring.contacts.pick')} icon="contact" onPress={() => void people()} loading={flow.reading} testID="import-contacts" />
      ) : null}
      {given ? null : canChooseFile ? (
        <View style={styles.file}>
          <Text variant="small" color="textSecondary">
            {t(contacts ? (canPickContacts() ? 'bring.contacts.bodyFile' : 'bring.contacts.how') : 'bring.choose.file')}
          </Text>
          <Button
            label={t(contacts ? 'bring.contacts.file' : flow.table ? 'bring.choose.again' : 'bring.choose.button')}
            icon="fileText"
            variant={flow.table || (contacts && canPickContacts()) ? 'secondary' : 'primary'}
            onPress={() => void choose()}
            loading={flow.reading}
            testID="import-file"
          />
        </View>
      ) : (
        <Note>{t('bring.choose.phoneOnly')}</Note>
      )}
      {flow.reading ? <Text color="textSecondary">{t('bring.choose.reading')}</Text> : null}
      {flow.problem ? <Note testID="import-problem">{words(flow.problem)}</Note> : null}
      <FormError error={flow.error} />
      {flow.table && !flow.problem ? (
        <View style={styles.found} testID="import-found">
          <Text variant="h4">{flow.kind ? t('bring.choose.looks', { kind: t(`bring.kind.${flow.kind}`) }) : t('bring.choose.tell')}</Text>
          <Text color="textSecondary">{t('bring.choose.rows', { n: flow.table.rows.length })}</Text>
          {contacts ? null : (
            <Field label={t('bring.choose.what')}>
              <Choice<ImportKind> options={kinds.map((key) => ({ key, label: t(`bring.kind.${key}`) }))} value={flow.kind as ImportKind} onChange={flow.setKind} testID="import-kind" />
            </Field>
          )}
        </View>
      ) : contacts || given ? null : (
        <Button
          label={blank === 'services' ? t('bring.choose.blank') : t('bring.choose.blankFor')}
          icon="download"
          variant="ghost"
          size="md"
          onPress={() => void shareCsv(t('bring.choose.blankFile', { kind: t(`bring.kind.${blank}`) }), [[...BLANK_SHEETS[blank]]], t('bring.choose.blankFor')).catch(flow.setError)}
          testID="import-blank"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  guide: { gap: spacing.sm, alignItems: 'flex-start' },
  file: { gap: spacing.md },
  found: { gap: spacing.md },
});
