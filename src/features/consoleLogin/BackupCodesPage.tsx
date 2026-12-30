/** Ten backup codes, shown once. Made right after the app is connected, or again from "Your Console Login" with a fresh code. */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { errorCode } from '@/lib/errors';
import { spacing, useTheme } from '@/theme';
import { Button, CheckRow, FormError, Text } from '@/ui';

import { newBackupCodes, typeCode } from './api';
import { CodeField } from './CodeField';
import { ConsoleShell } from './ConsoleShell';
import { CopyButton } from './CopyButton';

export function BackupCodesPage({ first, onMade, onDone, onBack }: { first: boolean; onMade: () => void; onDone: () => void; onBack?: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [code, setCode] = useState('');
  const [kept, setKept] = useState(false);
  // The first time the app's code was typed a moment ago; if it was longer ago, it is asked again.
  const [ask, setAsk] = useState(!first);
  const make = useMutation({
    mutationFn: async () => {
      if (ask) await typeCode(code);
      return newBackupCodes();
    },
    onSuccess: onMade,
    onError: (error) => {
      setCode('');
      if (errorCode(error) === 'code_needed') setAsk(true);
    },
  });
  const codes = make.data;
  if (codes) {
    return (
      <ConsoleShell title={t('consoleLogin.codesTitle')} subtitle={t('consoleLogin.codesSubtitle')} testID="console-codes-page">
        <View style={[styles.codes, { borderColor: theme.colors.border, borderRadius: theme.radius.md }]} testID="console-codes">
          {codes.map((c) => (
            <Text key={c} variant="h4" selectable style={styles.code}>
              {c}
            </Text>
          ))}
        </View>
        <View style={styles.row}>
          <CopyButton text={codes.join('\n')} label={t('consoleLogin.codesCopy')} testID="console-codes-copy" />
        </View>
        <CheckRow label={t('consoleLogin.codesKept')} value={kept} onChange={setKept} testID="console-codes-kept" />
        <Button label={t('common.done')} size="lg" disabled={!kept} onPress={onDone} testID="console-codes-done" />
      </ConsoleShell>
    );
  }
  return (
    <ConsoleShell title={t('consoleLogin.codesTitle')} subtitle={t(first ? 'consoleLogin.codesFirst' : 'consoleLogin.codesNew')} onBack={onBack} testID="console-codes-page">
      {ask ? <CodeField value={code} onChange={setCode} /> : null}
      <FormError error={make.error} />
      <Button label={t('consoleLogin.codesShow')} size="lg" disabled={ask && code.length !== 6} loading={make.isPending} onPress={() => make.mutate()} testID="console-codes-show" />
    </ConsoleShell>
  );
}

const styles = StyleSheet.create({
  codes: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, padding: spacing.md, rowGap: spacing.sm },
  // Two columns; a code reads left to right in every language.
  code: { width: '50%', textAlign: 'center', writingDirection: 'ltr' },
  row: { flexDirection: 'row' },
});
