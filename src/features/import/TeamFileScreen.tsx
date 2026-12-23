/** Do It For Me: the file goes to a private store that only Saloqo's administrators can open, each time on record. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Choice, Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { Button, CheckRow, FormError, HeaderBand, Icon, Screen, Text, TextField, useToast } from '@/ui';

import { useGiveToTeam, type Source } from './api';
import type { ImportKind } from './columns';
import { canChooseFile, pickFile, type Picked } from './device';
import { Note, own } from './parts';
import { fileKind, ImportFileError, MAX_BYTES, type FileProblem } from './readFile';

const ABOUT = ['customers', 'services', 'bookings', 'other'] as const;

export function TeamFileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const { branch } = useWorkspace();
  const give = useGiveToTeam();
  const [about, setAbout] = useState<ImportKind | 'other'>('customers');
  const [source, setSource] = useState<Source>('file');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<(Picked & { type: 'csv' | 'xlsx' }) | null>(null);
  const [problem, setProblem] = useState<FileProblem | 'wrong' | null>(null);
  const [consent, setConsent] = useState(false);

  const choose = async () => {
    const picked = await pickFile('.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').catch(() => null);
    if (!picked) return;
    setFile(null);
    setProblem(null);
    if (!picked.bytes.length) return setProblem('file_empty');
    if (picked.bytes.length > MAX_BYTES) return setProblem('file_too_big');
    try {
      const type = fileKind(picked.bytes);
      if (type === 'vcf') return setProblem('wrong');
      setFile({ ...picked, type });
    } catch (e) {
      setProblem(e instanceof ImportFileError ? e.problem : 'file_damaged');
    }
  };
  const send = () =>
    file &&
    give.mutate(
      { bytes: file.bytes, type: file.type, about, source, note, consent },
      {
        onSuccess: () => {
          toast(t('bring.team.sent'));
          router.dismissTo('/settings/bring-data');
        },
      },
    );

  return (
    <Screen
      header={<HeaderBand title={t('bring.team.title')} subtitle={branch.name} onBack />}
      footer={<Button label={t('bring.team.send')} icon="send" disabled={!file || !consent} loading={give.isPending} onPress={send} testID="team-send" />}
    >
      <View style={styles.body}>
        <Field label={t('bring.team.about')}>
          <Choice options={ABOUT.map((key) => ({ key, label: key === 'other' ? t('bring.team.other') : t(`bring.kind.${key}`) }))} value={about} onChange={setAbout} testID="team-about" />
        </Field>
        <Field label={t('bring.choose.from')}>
          <Choice options={(['fresha', 'booksy', 'file'] as const).map((key) => ({ key, label: t(`bring.source.${key}`) }))} value={source as 'file'} onChange={setSource} testID="team-source" />
        </Field>
        <View style={styles.section}>
          <Text variant="small" color="textSecondary">
            {t('bring.choose.file')}
          </Text>
          {file ? (
            <View style={styles.file} testID="team-file-name">
              <Icon name="fileText" size={18} />
              <Text style={styles.flex} numberOfLines={2}>
                {own(file.name)}
              </Text>
            </View>
          ) : null}
          {canChooseFile ? (
            <Button label={t(file ? 'bring.choose.again' : 'bring.choose.button')} icon="fileText" variant="secondary" onPress={() => void choose()} testID="team-file" />
          ) : (
            <Note>{t('bring.choose.phoneOnly')}</Note>
          )}
          {problem ? <Note testID="team-problem">{t(problem === 'wrong' ? 'bring.team.wrongFile' : `bring.problem.${problem}`)}</Note> : null}
        </View>
        <TextField label={t('bring.team.note')} value={note} onChangeText={setNote} maxLength={300} multiline testID="team-note" />
        <View style={styles.section}>
          <CheckRow label={t('bring.team.consent')} value={consent} onChange={setConsent} testID="team-consent" />
          <Text variant="small" color="textSecondary">
            {t('bring.team.rules')}
          </Text>
        </View>
        <FormError error={give.error} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  file: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
